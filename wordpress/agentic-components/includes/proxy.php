<?php
/**
 * POST /wp-json/agentic/v1/chat: the chat route for the proxy and direct modes. It speaks the same protocol as the
 * servers in server/ (protocol/README.md), and always answers with Server-Sent Events.
 *
 * Anyone who can see the page can call this route, and every answer costs money, so it limits how many messages each
 * visitor may send per hour (by IP address) and how long a request may be.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const AGENTIC_MAX_BODY  = 200000; // bytes: the whole conversation is sent each time, but not megabytes of it
const AGENTIC_MAX_TEXT  = 4000;   // characters in one message
const AGENTIC_ANTHROPIC = 'https://api.anthropic.com/v1/messages';

add_action(
	'rest_api_init',
	function () {
		register_rest_route(
			'agentic/v1',
			'/chat',
			array(
				'methods'             => 'POST',
				'callback'            => 'agentic_chat_route',
				'permission_callback' => '__return_true', // public, like the page the chat is on; limited below instead
			)
		);
	}
);

/** True while the visitor is under the hourly limit. Counts this request. */
function agentic_within_limit( int $per_hour ): bool {
	if ( $per_hour <= 0 ) {
		return true;
	}
	$key   = 'agentic_rate_' . md5( (string) ( $_SERVER['REMOTE_ADDR'] ?? '' ) );
	$count = (int) get_transient( $key );
	if ( $count >= $per_hour ) {
		return false;
	}
	set_transient( $key, $count + 1, HOUR_IN_SECONDS );
	return true;
}

/** Starts a streamed response: SSE headers, and every PHP output buffer flushed away so each event leaves at once. */
function agentic_start_stream(): void {
	header( 'Content-Type: text/event-stream' );
	header( 'Cache-Control: no-cache' );
	header( 'X-Accel-Buffering: no' ); // asks nginx not to hold the response back
	while ( ob_get_level() > 0 ) {
		ob_end_flush();
	}
}

function agentic_send( array $event ): void {
	echo Agentic_Stream_Relay::sse( $event ); // phpcs:ignore WordPress.Security.EscapeOutput -- JSON, not HTML
	flush();
}

/** Ends the stream with the protocol's "done", and stops WordPress from adding its own JSON response after it. */
function agentic_end_stream(): void {
	agentic_send( array( 'type' => 'done' ) );
	exit;
}

function agentic_chat_route( WP_REST_Request $request ) {
	$settings = agentic_settings();
	if ( 'endpoint' === $settings['mode'] ) {
		return new WP_Error( 'agentic_off', 'This route is only used in proxy and direct modes.', array( 'status' => 404 ) );
	}
	$body = $request->get_body();
	if ( strlen( $body ) > AGENTIC_MAX_BODY ) {
		return new WP_Error( 'agentic_too_large', 'The request is too large.', array( 'status' => 413 ) );
	}
	$chat  = json_decode( $body, true );
	$input = is_array( $chat ) ? ( $chat['input'] ?? null ) : null;
	if ( ! is_array( $chat ) || ! is_array( $chat['messages'] ?? null ) || ! is_array( $input ) ) {
		return new WP_Error( 'agentic_bad_request', "The body must be a JSON object with 'messages' and 'input'.", array( 'status' => 400 ) );
	}
	if ( 'text' === ( $input['type'] ?? '' ) && mb_strlen( (string) ( $input['text'] ?? '' ) ) > AGENTIC_MAX_TEXT ) {
		return new WP_Error( 'agentic_too_long', 'The message is too long.', array( 'status' => 400 ) );
	}
	if ( ! agentic_within_limit( (int) $settings['rate_limit'] ) ) {
		agentic_start_stream();
		agentic_send( array( 'type' => 'notice', 'level' => 'info', 'title' => 'Please wait a while', 'body' => 'You have sent a lot of messages in the last hour. Try again later.' ) );
		agentic_end_stream();
	}

	agentic_start_stream();
	'proxy' === $settings['mode'] ? agentic_proxy( $settings, $body ) : agentic_direct( $settings, $chat );
	agentic_end_stream();
}

/**
 * Proxy mode: forwards the request to your chat server and relays its stream back as it arrives. The server's
 * address and token never reach the browser.
 */
function agentic_proxy( array $settings, string $body ): void {
	$headers = array( 'Content-Type: application/json', 'Accept: text/event-stream' );
	if ( '' !== $settings['backend_token'] ) {
		$headers[] = 'Authorization: Bearer ' . $settings['backend_token'];
	}
	$buffer = '';
	agentic_curl(
		$settings['endpoint'],
		$headers,
		$body,
		function ( string $chunk ) use ( &$buffer ) {
			// Pass events through whole, but hold back the backend's own "done": this route sends exactly one.
			$buffer .= $chunk;
			while ( false !== ( $end = strpos( $buffer, "\n\n" ) ) ) {
				$event  = substr( $buffer, 0, $end + 2 );
				$buffer = substr( $buffer, $end + 2 );
				$data = json_decode( trim( substr( trim( $event ), 5 ) ), true );
				if ( 'done' !== ( $data['type'] ?? '' ) ) {
					echo $event; // phpcs:ignore WordPress.Security.EscapeOutput -- relayed SSE, not HTML
					flush();
				}
			}
		}
	);
}

/**
 * Direct mode: calls the model provider from this site and translates its stream. Text only: tools need the agent
 * loop in server/, which keeps the history of tool calls this simple route does not.
 */
function agentic_direct( array $settings, array $chat ): void {
	$input = $chat['input'];
	if ( 'text' !== ( $input['type'] ?? '' ) ) {
		agentic_send( array( 'type' => 'error', 'message' => 'This chat cannot run tools. Use the proxy mode with a chat server for that.' ) );
		return;
	}
	if ( '' === $settings['api_key'] ) {
		agentic_send( array( 'type' => 'error', 'message' => 'The chat is not set up yet.' ) );
		return;
	}
	$turns = Agentic_Stream_Relay::text_turns( $chat['messages'], (string) $input['text'] );
	$relay = new Agentic_Stream_Relay( $settings['provider'], 'agentic_send' );

	if ( 'anthropic' === $settings['provider'] ) {
		$body    = array(
			'model'      => $settings['model'],
			'max_tokens' => 16000,
			'system'     => $settings['system'],
			'messages'   => array_map( fn( $t ) => array( 'role' => $t['role'], 'content' => $t['text'] ), $turns ),
			'thinking'   => array( 'type' => 'adaptive', 'display' => 'summarized' ),
			'stream'     => true,
			// If the model declines on policy grounds, the API retries on a fallback model within the same call.
			'fallbacks'  => 'default',
		);
		$headers = array(
			'Content-Type: application/json',
			'x-api-key: ' . $settings['api_key'],
			'anthropic-version: 2026-10-21',
			'anthropic-beta: server-side-fallback-2026-07-01',
		);
		$url     = AGENTIC_ANTHROPIC;
	} else {
		$messages = array( array( 'role' => 'system', 'content' => $settings['system'] ) );
		foreach ( $turns as $turn ) {
			$messages[] = array( 'role' => $turn['role'], 'content' => $turn['text'] );
		}
		$body    = array( 'model' => $settings['model'], 'messages' => $messages, 'stream' => true );
		$headers = array( 'Content-Type: application/json', 'Authorization: Bearer ' . $settings['api_key'] );
		$url     = rtrim( $settings['base_url'], '/' ) . '/chat/completions';
	}
	agentic_curl( $url, $headers, wp_json_encode( $body ), array( $relay, 'feed' ) );
}

/**
 * POSTs with cURL and hands each chunk of the response to $on_chunk as it arrives. (wp_remote_post cannot stream.)
 * A failure is reported to the person in general terms; the detail goes to the PHP error log.
 */
function agentic_curl( string $url, array $headers, string $body, callable $on_chunk ): void {
	$status  = 0;
	$errors  = '';
	$handle  = curl_init( $url );
	curl_setopt_array(
		$handle,
		array(
			CURLOPT_POST           => true,
			CURLOPT_HTTPHEADER     => $headers,
			CURLOPT_POSTFIELDS     => $body,
			CURLOPT_CONNECTTIMEOUT => 10,
			CURLOPT_TIMEOUT        => 300,
			CURLOPT_WRITEFUNCTION  => function ( $curl, string $chunk ) use ( &$status, &$errors, $on_chunk ) {
				$status = (int) curl_getinfo( $curl, CURLINFO_RESPONSE_CODE );
				if ( $status >= 400 ) {
					$errors .= $chunk; // an error body, not a stream: keep it for the log
				} else {
					$on_chunk( $chunk );
				}
				return strlen( $chunk );
			},
		)
	);
	$ok = curl_exec( $handle );
	if ( false === $ok || $status >= 400 ) {
		error_log( 'Agentic Chat: ' . ( false === $ok ? curl_error( $handle ) : "HTTP $status " . substr( $errors, 0, 500 ) ) );
		agentic_send( array( 'type' => 'error', 'message' => 'The chat service did not answer. Please try again.' ) );
	}
}
