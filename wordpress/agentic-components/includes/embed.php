<?php
/**
 * Putting the chat on a page: the [agentic_chat] shortcode and the "Agentic chat" block. Both print the same
 * <agentic-chat> element and load the web component as a JavaScript module. The chat draws in its own shadow root, so
 * the site's theme cannot break it, and its styles cannot leak into the theme.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** The chat's config, as the web component reads it (ChatConfig in client/core/protocol.js). */
function agentic_config( array $settings ): array {
	$config = array(
		'title'   => $settings['title'],
		'welcome' => array( 'title' => $settings['welcome_title'] ),
	);
	$optional = array(
		'subtitle' => $settings['subtitle'],
		'footer'   => $settings['footer'],
	);
	foreach ( $optional as $key => $value ) {
		if ( '' !== $value ) {
			$config[ $key ] = $value;
		}
	}
	if ( '' !== $settings['welcome_body'] ) {
		$config['welcome']['body'] = $settings['welcome_body'];
	}
	$suggestions = array_values( array_filter( array_map( 'trim', explode( "\n", $settings['suggestions'] ) ) ) );
	if ( $suggestions ) {
		$config['welcome']['suggestions'] = $suggestions;
	}
	if ( '' !== $settings['banner'] ) {
		$config['banner'] = array( 'text' => $settings['banner'], 'level' => 'warning' );
	}
	if ( '' !== $settings['placeholder'] ) {
		$config['composer'] = array( 'placeholder' => $settings['placeholder'] );
	}
	if ( '' !== $settings['accent'] ) {
		$config['theme'] = array( 'accent' => $settings['accent'] );
	}
	return $config;
}

/** Where the browser sends messages: your server in endpoint mode, otherwise this site's own route. */
function agentic_browser_endpoint( array $settings ): string {
	return 'endpoint' === $settings['mode'] ? $settings['endpoint'] : rest_url( 'agentic/v1/chat' );
}

/** The <agentic-chat> element. `height` is any CSS length. */
function agentic_render( array $attributes = array() ): string {
	$settings = agentic_settings();
	$endpoint = agentic_browser_endpoint( $settings );
	if ( '' === $endpoint ) {
		return current_user_can( 'manage_options' ) ? '<p><em>Agentic Chat: set a chat server URL under Settings → Agentic Chat.</em></p>' : '';
	}
	wp_enqueue_script_module( 'agentic-chat' );
	$height = sanitize_text_field( $attributes['height'] ?? '640px' );
	return sprintf(
		'<agentic-chat endpoint="%s" config="%s" style="%s"></agentic-chat>',
		esc_url( $endpoint ),
		esc_attr( wp_json_encode( agentic_config( $settings ) ) ),
		esc_attr( 'display:block;height:' . $height )
	);
}

add_action(
	'init',
	function () {
		// A module, so the browser loads assets/core/*.js itself through the imports in agentic-chat.js.
		wp_register_script_module(
			'agentic-chat',
			plugins_url( 'assets/web-component/agentic-chat.js', AGENTIC_COMPONENTS_FILE ),
			array(),
			AGENTIC_COMPONENTS_VERSION
		);

		add_shortcode( 'agentic_chat', fn( $attributes ) => agentic_render( is_array( $attributes ) ? $attributes : array() ) );

		// The block needs no build step: block.js uses the editor's own globals instead of JSX.
		wp_register_script(
			'agentic-chat-block',
			plugins_url( 'block.js', AGENTIC_COMPONENTS_FILE ),
			array( 'wp-blocks', 'wp-element', 'wp-components', 'wp-block-editor' ),
			AGENTIC_COMPONENTS_VERSION,
			true
		);
		register_block_type(
			'agentic/chat',
			array(
				'editor_script'   => 'agentic-chat-block',
				'attributes'      => array( 'height' => array( 'type' => 'string', 'default' => '640px' ) ),
				'render_callback' => fn( $attributes ) => agentic_render( $attributes ),
			)
		);
	}
);
