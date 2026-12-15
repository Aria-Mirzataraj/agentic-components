<?php
/**
 * Tests for Agentic_Stream_Relay, in plain PHP with no test framework and no WordPress:
 *
 *     php wordpress/tests/test-stream-relay.php
 *
 * Each check prints "ok" or "FAIL"; the script exits with 1 if any failed.
 */

require __DIR__ . '/../agentic-components/includes/class-stream-relay.php';

$failed = 0;
function check( string $name, $actual, $expected ): void {
	global $failed;
	$ok = $actual === $expected;
	$failed += $ok ? 0 : 1;
	echo ( $ok ? 'ok    ' : 'FAIL  ' ) . $name . "\n";
	if ( ! $ok ) {
		echo '      expected ' . json_encode( $expected ) . "\n      got      " . json_encode( $actual ) . "\n";
	}
}

/** Feeds a provider stream in awkward pieces, as a network delivers it, and returns the events. */
function relay( string $provider, string $stream, int $piece = 7 ): array {
	$events = array();
	$relay  = new Agentic_Stream_Relay( $provider, function ( array $event ) use ( &$events ) { $events[] = $event; } );
	foreach ( str_split( $stream, $piece ) as $chunk ) {
		$relay->feed( $chunk );
	}
	return $events;
}

$anthropic = implode(
	"\n\n",
	array(
		'event: message_start' . "\n" . 'data: {"type":"message_start","message":{}}',
		'event: content_block_delta' . "\n" . 'data: {"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"Hm"}}',
		'event: content_block_delta' . "\n" . 'data: {"type":"content_block_delta","index":1,"delta":{"type":"text_delta","text":"Héllo"}}',
		'event: message_delta' . "\n" . 'data: {"type":"message_delta","delta":{"stop_reason":"end_turn"}}',
	)
) . "\n\n";
check(
	'anthropic: thinking and text, split mid-line',
	relay( 'anthropic', $anthropic ),
	array( array( 'type' => 'reasoning.delta', 'text' => 'Hm' ), array( 'type' => 'text.delta', 'text' => 'Héllo' ) )
);
check(
	'anthropic: a refusal becomes a notice',
	relay( 'anthropic', "data: {\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"refusal\"}}\n\n" )[0]['type'],
	'notice'
);

$openai = "data: {\"choices\":[{\"delta\":{\"content\":\"Hi\"}}]}\r\n\r\ndata: {\"choices\":[{\"delta\":{\"reasoning_content\":\"r\",\"content\":\" there\"},\"finish_reason\":\"stop\"}]}\n\ndata: [DONE]\n\n";
check(
	'openai: content and reasoning, with \r\n line ends',
	relay( 'openai_compatible', $openai, 5 ),
	array( array( 'type' => 'text.delta', 'text' => 'Hi' ), array( 'type' => 'reasoning.delta', 'text' => 'r' ), array( 'type' => 'text.delta', 'text' => ' there' ) )
);

$messages = array(
	array( 'role' => 'user', 'parts' => array( array( 'type' => 'text', 'text' => 'Hi' ) ) ),
	array( 'role' => 'assistant', 'parts' => array( array( 'type' => 'notice', 'title' => 'x' ), array( 'type' => 'text', 'text' => 'Hello' ) ) ),
);
check(
	'text_turns keeps only text, and adds the question',
	Agentic_Stream_Relay::text_turns( $messages, 'Again' ),
	array( array( 'role' => 'user', 'text' => 'Hi' ), array( 'role' => 'assistant', 'text' => 'Hello' ), array( 'role' => 'user', 'text' => 'Again' ) )
);
check( 'sse framing', Agentic_Stream_Relay::sse( array( 'type' => 'done' ) ), "data: {\"type\":\"done\"}\n\n" );

exit( $failed > 0 ? 1 : 0 );
