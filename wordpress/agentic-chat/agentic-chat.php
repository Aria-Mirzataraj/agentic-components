<?php
/**
 * Plugin Name:       Agentic Chat
 * Description:       An AI chat button in the corner of every page, or a chat inside any page with [agentic_chat].
 * Version:           1.0.0
 * Requires at least: 6.3
 * Requires PHP:      8.1
 * License:           MIT
 *
 * How it works:
 *   - The chat itself is agentic-chat.js (the same file as chat/agentic-chat.js in this repository).
 *   - This file adds a settings page, puts the chat on your pages, and answers its messages at
 *     /wp-json/agentic-chat/v1/chat by asking the model provider with the key you saved. The key stays on the server.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit; // This file only runs inside WordPress.
}

const AGENTIC_CHAT_OPTION = 'agentic_chat';

/** The saved settings, with defaults for anything not set yet. */
function agentic_chat_settings(): array {
	$defaults = array(
		'provider'    => 'anthropic',
		'api_key'     => '',
		'model'       => 'claude-opus-5-5',
		'base_url'    => 'https://api.openai.com/v1',
		'prompt'      => 'You are a helpful assistant on this website. Answer clearly and briefly.',
		'everywhere'  => '1',
		'name'        => get_bloginfo( 'name' ),
		'subtitle'    => '',
		'greeting'    => 'Hi! How can I help?',
		'suggestions' => '',
		'accent'      => '',
		'footer'      => 'AI can make mistakes. Check important information.',
		'per_hour'    => 30,
	);
	$saved = get_option( AGENTIC_CHAT_OPTION, array() );
	return array_merge( $defaults, is_array( $saved ) ? $saved : array() );
}

// ---- Settings page (Settings → Agentic Chat) -------------------------------------------------------------------------

/** The fields on the settings page: key => [label, help text, input type]. */
function agentic_chat_fields(): array {
	return array(
		'provider'    => array( 'Provider', 'anthropic or openai (openai also covers any OpenAI-compatible API).', 'text' ),
		'api_key'     => array( 'API key', 'Kept on this server; visitors never see it. Leave empty to keep the saved key.', 'password' ),
		'model'       => array( 'Model', 'Such as claude-opus-5-5.', 'text' ),
		'base_url'    => array( 'OpenAI base URL', 'Only for openai. Change it to use another OpenAI-compatible API.', 'url' ),
		'prompt'      => array( 'Instructions', 'What the model is told before every conversation.', 'textarea' ),
		'everywhere'  => array( 'Chat button on every page', 'Tick to show the button in the bottom-right corner of every page.', 'checkbox' ),
		'name'        => array( 'Name', 'Shown at the top of the chat.', 'text' ),
		'subtitle'    => array( 'Subtitle', 'A short line under the name.', 'text' ),
		'greeting'    => array( 'Greeting', 'The heading before the first message.', 'text' ),
		'suggestions' => array( 'Suggested questions', 'One per line.', 'textarea' ),
		'accent'      => array( 'Accent colour', 'Any CSS colour, such as #2563eb. Leave empty for black.', 'text' ),
		'footer'      => array( 'Small print', 'Shown under the message box.', 'text' ),
		'per_hour'    => array( 'Messages per visitor per hour', 'Every answer costs money. 0 means no limit.', 'number' ),
	);
}

add_action(
	'admin_init',
	function () {
		register_setting( 'agentic_chat', AGENTIC_CHAT_OPTION, array( 'sanitize_callback' => 'agentic_chat_sanitize' ) );
	}
);

add_action(
	'admin_menu',
	function () {
		add_options_page( 'Agentic Chat', 'Agentic Chat', 'manage_options', 'agentic-chat', 'agentic_chat_settings_page' );
	}
);

/** Cleans what the form sends before it is saved. Nothing typed into a form is trusted as it is. */
function agentic_chat_sanitize( $input ): array {
	$input = is_array( $input ) ? $input : array();
	$out   = array();
	foreach ( agentic_chat_fields() as $key => [ , , $type ] ) {
		$value = $input[ $key ] ?? '';
		if ( 'checkbox' === $type ) {
			$out[ $key ] = empty( $value ) ? '0' : '1';
		} elseif ( 'number' === $type ) {
			$out[ $key ] = max( 0, (int) $value );
		} elseif ( 'textarea' === $type ) {
			$out[ $key ] = sanitize_textarea_field( $value );
		} elseif ( 'url' === $type ) {
			$out[ $key ] = esc_url_raw( $value );
		} else {
			$out[ $key ] = sanitize_text_field( $value );
		}
	}
	if ( '' === $out['api_key'] ) {
		$out['api_key'] = agentic_chat_settings()['api_key']; // an empty box keeps the saved key
	}
	return $out;
}

function agentic_chat_settings_page(): void {
	$settings = agentic_chat_settings();
	echo '<div class="wrap"><h1>Agentic Chat</h1>';
	echo '<p>Shows an AI chat on your site. To put a chat inside a page instead of (or as well as) the corner button, add the <code>[agentic_chat]</code> shortcode to that page.</p>';
	echo '<form method="post" action="options.php">';
	settings_fields( 'agentic_chat' );
	echo '<table class="form-table" role="presentation">';
	foreach ( agentic_chat_fields() as $key => [ $label, $help, $type ] ) {
		$name  = esc_attr( AGENTIC_CHAT_OPTION . "[$key]" );
		$value = (string) $settings[ $key ];
		echo '<tr><th scope="row"><label for="' . esc_attr( $key ) . '">' . esc_html( $label ) . '</label></th><td>';
		if ( 'textarea' === $type ) {
			echo '<textarea id="' . esc_attr( $key ) . '" name="' . $name . '" rows="3" class="large-text">' . esc_textarea( $value ) . '</textarea>';
		} elseif ( 'checkbox' === $type ) {
			echo '<input type="checkbox" id="' . esc_attr( $key ) . '" name="' . $name . '" value="1"' . checked( $value, '1', false ) . '>';
		} elseif ( 'password' === $type ) {
			echo '<input type="password" autocomplete="off" id="' . esc_attr( $key ) . '" name="' . $name . '" class="regular-text" placeholder="' . ( '' === $value ? '' : 'Saved' ) . '">';
		} else {
			echo '<input type="' . esc_attr( $type ) . '" id="' . esc_attr( $key ) . '" name="' . $name . '" value="' . esc_attr( $value ) . '" class="regular-text">';
		}
		echo '<p class="description">' . esc_html( $help ) . '</p></td></tr>';
	}
	echo '</table>';
	submit_button();
	echo '</form></div>';
}

// ---- Putting the chat on pages ---------------------------------------------------------------------------------------

/** The <agentic-chat> element, with the settings as its attributes. */
function agentic_chat_element( bool $inline ): string {
	$settings   = agentic_chat_settings();
	$attributes = array(
		'endpoint'    => rest_url( 'agentic-chat/v1/chat' ),
		'name'        => $settings['name'],
		'subtitle'    => $settings['subtitle'],
		'greeting'    => $settings['greeting'],
		'suggestions' => implode( '|', array_filter( array_map( 'trim', explode( "\n", $settings['suggestions'] ) ) ) ),
		'accent'      => $settings['accent'],
		'footer'      => $settings['footer'],
	);
	$html = '<agentic-chat' . ( $inline ? ' inline' : '' );
	foreach ( $attributes as $name => $value ) {
		if ( '' !== $value ) {
			$html .= ' ' . $name . '="' . esc_attr( $value ) . '"';
		}
	}
	return $html . '></agentic-chat>';
}

add_action(
	'wp_enqueue_scripts',
	function () {
		wp_register_script( 'agentic-chat', plugins_url( 'agentic-chat.js', __FILE__ ), array(), '1.0.0', array( 'strategy' => 'defer' ) );
	}
);

// The chat button in the corner of every page.
add_action(
	'wp_footer',
	function () {
		if ( '1' !== agentic_chat_settings()['everywhere'] ) {
			return;
		}
		wp_enqueue_script( 'agentic-chat' );
		echo agentic_chat_element( false ); // phpcs:ignore WordPress.Security.EscapeOutput -- every attribute is escaped above
	}
);

// [agentic_chat] puts the chat inside a page. [agentic_chat height="500px"] sets its height.
add_shortcode(
	'agentic_chat',
	function ( $attributes ) {
		wp_enqueue_script( 'agentic-chat' );
		$height = sanitize_text_field( ( is_array( $attributes ) ? $attributes['height'] ?? '' : '' ) ?: '600px' );
		return str_replace( '<agentic-chat inline', '<agentic-chat inline style="height:' . esc_attr( $height ) . '"', agentic_chat_element( true ) );
	}
);

// ---- Answering messages ----------------------------------------------------------------------------------------------

add_action(
	'rest_api_init',
	function () {
		register_rest_route(
			'agentic-chat/v1',
			'/chat',
			array(
				'methods'             => 'POST',
				'callback'            => 'agentic_chat_answer',
				'permission_callback' => '__return_true', // anyone who can see the chat may use it; limited per hour below
			)
		);
	}
);

/** Sends one piece of the answer to the browser, in the chat's format, straight away. */
function agentic_chat_send( string $data ): void {
	echo 'data: ' . $data . "\n\n"; // phpcs:ignore WordPress.Security.EscapeOutput -- JSON for the chat, not HTML
	flush();
}

/** The conversation from the request, or null if it is not one. Anything can be sent to a server, so check it all. */
function agentic_chat_clean( $body ): ?array {
	$messages = is_array( $body ) ? ( $body['messages'] ?? null ) : null;
	if ( ! is_array( $messages ) || array() === $messages || count( $messages ) > 40 ) {
		return null;
	}
	$cleaned    = array();
	$characters = 0;
	foreach ( $messages as $message ) {
		$role    = $message['role'] ?? '';
		$content = $message['content'] ?? null;
		if ( ! in_array( $role, array( 'user', 'assistant' ), true ) || ! is_string( $content ) ) {
			return null;
		}
		$characters += mb_strlen( $content );
		$cleaned[]   = array( 'role' => $role, 'content' => $content );
	}
	return 'user' === end( $cleaned )['role'] && $characters <= 20000 ? $cleaned : null;
}

/** True while this visitor has sent fewer messages this hour than the limit. Counts this one. */
function agentic_chat_within_limit( int $per_hour ): bool {
	if ( $per_hour <= 0 ) {
		return true;
	}
	$key   = 'agentic_chat_' . md5( (string) ( $_SERVER['REMOTE_ADDR'] ?? '' ) );
	$count = (int) get_transient( $key );
	set_transient( $key, $count + 1, HOUR_IN_SECONDS );
	return $count < $per_hour;
}

function agentic_chat_answer( WP_REST_Request $request ) {
	$settings = agentic_chat_settings();
	$messages = agentic_chat_clean( json_decode( $request->get_body(), true ) );
	if ( null === $messages ) {
		return new WP_Error( 'agentic_chat_bad_request', 'Send {"messages": [...]}, ending with a message from the user.', array( 'status' => 400 ) );
	}

	// From here on the answer is streamed: each piece is sent as soon as it arrives. PHP normally collects output and
	// sends it all at the end, so that collecting ("output buffering") is switched off first.
	header( 'Content-Type: text/event-stream' );
	header( 'Cache-Control: no-cache' );
	header( 'X-Accel-Buffering: no' ); // asks nginx not to hold the answer back either
	while ( ob_get_level() > 0 ) {
		ob_end_flush();
	}

	if ( '' === $settings['api_key'] ) {
		agentic_chat_send( wp_json_encode( array( 'error' => 'The chat is not set up yet.' ) ) );
	} elseif ( ! agentic_chat_within_limit( (int) $settings['per_hour'] ) ) {
		agentic_chat_send( wp_json_encode( array( 'error' => 'You have sent a lot of messages. Please try again later.' ) ) );
	} else {
		agentic_chat_ask_model( $settings, $messages );
	}
	agentic_chat_send( '[DONE]' );
	exit; // the answer is complete; stop WordPress from adding anything after it
}

/**
 * Asks the model provider and passes its answer on, piece by piece. The provider streams Server-Sent Events too; each
 * "data:" line it sends is read, and the text in it is sent on in the chat's own, simpler format.
 */
function agentic_chat_ask_model( array $settings, array $messages ): void {
	if ( 'anthropic' === $settings['provider'] ) {
		$url     = 'https://api.anthropic.com/v1/messages';
		$headers = array( 'Content-Type: application/json', 'x-api-key: ' . $settings['api_key'], 'anthropic-version: 2026-10-21' );
		$body    = array( 'model' => $settings['model'], 'max_tokens' => 16000, 'system' => $settings['prompt'], 'messages' => $messages, 'stream' => true );
		$text_of = function ( array $event ) {
			if ( 'message_delta' === ( $event['type'] ?? '' ) && 'refusal' === ( $event['delta']['stop_reason'] ?? '' ) ) {
				agentic_chat_send( wp_json_encode( array( 'error' => 'The model declined to answer this.' ) ) );
			}
			return 'text_delta' === ( $event['delta']['type'] ?? '' ) ? $event['delta']['text'] : null;
		};
	} else {
		$url     = rtrim( $settings['base_url'], '/' ) . '/chat/completions';
		$headers = array( 'Content-Type: application/json', 'Authorization: Bearer ' . $settings['api_key'] );
		$body    = array( 'model' => $settings['model'], 'messages' => array_merge( array( array( 'role' => 'system', 'content' => $settings['prompt'] ) ), $messages ), 'stream' => true );
		$text_of = fn( array $event ) => $event['choices'][0]['delta']['content'] ?? null;
	}

	$buffer = '';
	$status = 0;
	$curl   = curl_init( $url );
	curl_setopt_array(
		$curl,
		array(
			CURLOPT_POST           => true,
			CURLOPT_HTTPHEADER     => $headers,
			CURLOPT_POSTFIELDS     => wp_json_encode( $body ),
			CURLOPT_CONNECTTIMEOUT => 10,
			CURLOPT_TIMEOUT        => 300,
			// Called with each chunk of the provider's answer as it arrives. A chunk can end mid-line, so text is kept
			// in $buffer until its line is complete.
			CURLOPT_WRITEFUNCTION  => function ( $curl, string $chunk ) use ( &$buffer, &$status, $text_of ) {
				$status  = (int) curl_getinfo( $curl, CURLINFO_RESPONSE_CODE );
				$buffer .= $chunk;
				while ( $status < 400 && false !== ( $end = strpos( $buffer, "\n" ) ) ) {
					$line   = trim( substr( $buffer, 0, $end ) );
					$buffer = substr( $buffer, $end + 1 );
					$event  = str_starts_with( $line, 'data:' ) ? json_decode( trim( substr( $line, 5 ) ), true ) : null;
					$text   = is_array( $event ) ? $text_of( $event ) : null;
					if ( is_string( $text ) && '' !== $text ) {
						agentic_chat_send( wp_json_encode( array( 'text' => $text ) ) );
					}
				}
				return strlen( $chunk );
			},
		)
	);
	$ok = curl_exec( $curl );
	if ( false === $ok || $status >= 400 ) {
		// The details go to the PHP error log; the visitor gets a plain message.
		error_log( 'Agentic Chat: ' . ( false === $ok ? curl_error( $curl ) : "HTTP $status " . substr( $buffer, 0, 500 ) ) );
		agentic_chat_send( wp_json_encode( array( 'error' => 'Something went wrong. Please try again.' ) ) );
	}
}
