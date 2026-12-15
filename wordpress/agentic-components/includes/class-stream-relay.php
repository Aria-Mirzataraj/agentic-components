<?php
/**
 * Turns a model provider's streamed answer into the chat protocol's events. Plain PHP with no WordPress in it, so it
 * can be read, reused and tested on its own.
 *
 * Providers stream Server-Sent Events: lines of "data: {json}". A network chunk can end in the middle of a line, so
 * text is buffered until a whole line has arrived, then each line is translated.
 */

final class Agentic_Stream_Relay {
	/** Text received but not yet a whole line. */
	private string $buffer = '';

	/**
	 * @param string   $provider "anthropic" or "openai_compatible".
	 * @param callable $emit     Called with each protocol event, as an array.
	 */
	public function __construct( private string $provider, private $emit ) {}

	/** Feeds the next chunk of the provider's response. */
	public function feed( string $chunk ): void {
		$this->buffer .= $chunk;
		while ( false !== ( $end = strpos( $this->buffer, "\n" ) ) ) {
			$line         = rtrim( substr( $this->buffer, 0, $end ), "\r" );
			$this->buffer = substr( $this->buffer, $end + 1 );
			if ( str_starts_with( $line, 'data:' ) ) {
				$this->line( ltrim( substr( $line, 5 ) ) );
			}
		}
	}

	private function line( string $data ): void {
		if ( '[DONE]' === $data ) {
			return; // OpenAI's end marker. The protocol's own "done" is sent by the caller.
		}
		$event = json_decode( $data, true );
		if ( ! is_array( $event ) ) {
			return;
		}
		'anthropic' === $this->provider ? $this->anthropic( $event ) : $this->openai( $event );
	}

	/** The Messages API's stream: text and thinking arrive as content_block_delta events. */
	private function anthropic( array $event ): void {
		$type = $event['type'] ?? '';
		if ( 'content_block_delta' === $type ) {
			$delta = $event['delta'] ?? array();
			if ( 'text_delta' === ( $delta['type'] ?? '' ) ) {
				( $this->emit )( array( 'type' => 'text.delta', 'text' => (string) $delta['text'] ) );
			} elseif ( 'thinking_delta' === ( $delta['type'] ?? '' ) ) {
				( $this->emit )( array( 'type' => 'reasoning.delta', 'text' => (string) $delta['thinking'] ) );
			}
		} elseif ( 'message_delta' === $type ) {
			$stop = $event['delta']['stop_reason'] ?? null;
			if ( 'refusal' === $stop ) {
				( $this->emit )( array( 'type' => 'notice', 'level' => 'warning', 'title' => 'The model declined to answer this', 'body' => 'Try asking in a different way.' ) );
			} elseif ( 'max_tokens' === $stop ) {
				( $this->emit )( array( 'type' => 'error', 'message' => 'The answer was too long to finish.' ) );
			}
		} elseif ( 'error' === $type ) {
			( $this->emit )( array( 'type' => 'error', 'message' => 'The model provider reported an error. Please try again.' ) );
		}
	}

	/** The Chat Completions stream: text arrives in choices[0].delta.content. */
	private function openai( array $event ): void {
		$choice = $event['choices'][0] ?? null;
		if ( ! is_array( $choice ) ) {
			return;
		}
		$delta = $choice['delta'] ?? array();
		// Some servers stream reasoning in a field the official API does not have; its name varies.
		$reasoning = $delta['reasoning_content'] ?? $delta['reasoning'] ?? null;
		if ( is_string( $reasoning ) && '' !== $reasoning ) {
			( $this->emit )( array( 'type' => 'reasoning.delta', 'text' => $reasoning ) );
		}
		if ( isset( $delta['content'] ) && is_string( $delta['content'] ) && '' !== $delta['content'] ) {
			( $this->emit )( array( 'type' => 'text.delta', 'text' => $delta['content'] ) );
		}
		if ( 'length' === ( $choice['finish_reason'] ?? null ) ) {
			( $this->emit )( array( 'type' => 'error', 'message' => 'The answer was too long to finish.' ) );
		}
	}

	/**
	 * The conversation as plain text turns: [ [ 'role' => 'user', 'text' => '...' ], ... ]. The direct mode answers
	 * with text only (no tools), so only text parts are kept.
	 */
	public static function text_turns( array $messages, string $question ): array {
		$turns = array();
		foreach ( $messages as $message ) {
			$text = '';
			foreach ( $message['parts'] ?? array() as $part ) {
				if ( 'text' === ( $part['type'] ?? '' ) && is_string( $part['text'] ?? null ) ) {
					$text .= $part['text'];
				}
			}
			if ( '' !== trim( $text ) ) {
				$turns[] = array( 'role' => 'assistant' === ( $message['role'] ?? '' ) ? 'assistant' : 'user', 'text' => $text );
			}
		}
		$turns[] = array( 'role' => 'user', 'text' => $question );
		return $turns;
	}

	/** One protocol event as Server-Sent Events text. */
	public static function sse( array $event ): string {
		return 'data: ' . json_encode( $event, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) . "\n\n";
	}
}
