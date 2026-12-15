<?php
/**
 * The settings page (Settings → Agentic Chat). Everything is stored in one option, `agentic_components`.
 *
 * Three ways to answer, from simplest to host to most self-contained:
 *   endpoint  The browser talks straight to a chat server you run elsewhere (server/python or server/node).
 *             WordPress only shows the chat.
 *   proxy     The browser talks to this site, and this site forwards to your chat server. The server's address
 *             (and any token for it) stay private, and this site can limit how often each visitor asks.
 *   direct    This site calls a model provider itself, with a key stored here. Nothing else to host, but answers
 *             are text only (no tools), and some shared hosts hold back or cut off long streamed responses.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const AGENTIC_OPTION = 'agentic_components';

/** The settings, with a default for anything not set yet. */
function agentic_settings(): array {
	$defaults = array(
		'mode'            => 'endpoint',
		'endpoint'        => '',
		'backend_token'   => '',
		'provider'        => 'anthropic',
		'api_key'         => '',
		'base_url'        => 'https://api.openai.com/v1',
		'model'           => 'claude-opus-5-5',
		'system'          => 'You are a helpful assistant on this website. Keep answers short.',
		'rate_limit'      => 30,
		'title'           => get_bloginfo( 'name' ),
		'subtitle'        => '',
		'welcome_title'   => 'How can I help?',
		'welcome_body'    => '',
		'suggestions'     => '',
		'accent'          => '',
		'banner'          => '',
		'footer'          => '',
		'placeholder'     => '',
	);
	$saved = get_option( AGENTIC_OPTION, array() );
	return array_merge( $defaults, is_array( $saved ) ? $saved : array() );
}

/** Cleans what the settings form sends before it is stored. Nothing typed into a form is trusted as it is. */
function agentic_sanitize( $input ): array {
	$input = is_array( $input ) ? $input : array();
	$old   = agentic_settings();
	$out   = array(
		'mode'          => in_array( $input['mode'] ?? '', array( 'endpoint', 'proxy', 'direct' ), true ) ? $input['mode'] : 'endpoint',
		'endpoint'      => esc_url_raw( $input['endpoint'] ?? '' ),
		'provider'      => in_array( $input['provider'] ?? '', array( 'anthropic', 'openai_compatible' ), true ) ? $input['provider'] : 'anthropic',
		'base_url'      => esc_url_raw( $input['base_url'] ?? '' ),
		'model'         => sanitize_text_field( $input['model'] ?? '' ),
		'system'        => sanitize_textarea_field( $input['system'] ?? '' ),
		'rate_limit'    => max( 0, (int) ( $input['rate_limit'] ?? 30 ) ),
		'title'         => sanitize_text_field( $input['title'] ?? '' ),
		'subtitle'      => sanitize_text_field( $input['subtitle'] ?? '' ),
		'welcome_title' => sanitize_text_field( $input['welcome_title'] ?? '' ),
		'welcome_body'  => sanitize_textarea_field( $input['welcome_body'] ?? '' ),
		'suggestions'   => sanitize_textarea_field( $input['suggestions'] ?? '' ),
		'accent'        => sanitize_text_field( $input['accent'] ?? '' ),
		'banner'        => sanitize_text_field( $input['banner'] ?? '' ),
		'footer'        => sanitize_text_field( $input['footer'] ?? '' ),
		'placeholder'   => sanitize_text_field( $input['placeholder'] ?? '' ),
	);
	// Secrets are never shown back in the form. An empty box means "keep the one already saved".
	foreach ( array( 'api_key', 'backend_token' ) as $secret ) {
		$given          = trim( (string) ( $input[ $secret ] ?? '' ) );
		$out[ $secret ] = '' === $given ? $old[ $secret ] : sanitize_text_field( $given );
	}
	return $out;
}

add_action(
	'admin_init',
	function () {
		register_setting( 'agentic_components', AGENTIC_OPTION, array( 'sanitize_callback' => 'agentic_sanitize' ) );
	}
);

add_action(
	'admin_menu',
	function () {
		add_options_page( 'Agentic Chat', 'Agentic Chat', 'manage_options', 'agentic-components', 'agentic_settings_page' );
	}
);

/** One row of the settings table. */
function agentic_field( string $key, string $label, string $help = '', string $type = 'text' ): void {
	$settings = agentic_settings();
	$name     = AGENTIC_OPTION . "[$key]";
	echo '<tr><th scope="row"><label for="' . esc_attr( $key ) . '">' . esc_html( $label ) . '</label></th><td>';
	if ( 'textarea' === $type ) {
		echo '<textarea id="' . esc_attr( $key ) . '" name="' . esc_attr( $name ) . '" rows="3" class="large-text">' . esc_textarea( $settings[ $key ] ) . '</textarea>';
	} elseif ( 'secret' === $type ) {
		$placeholder = '' === $settings[ $key ] ? '' : 'Saved. Leave empty to keep it.';
		echo '<input type="password" autocomplete="off" id="' . esc_attr( $key ) . '" name="' . esc_attr( $name ) . '" class="regular-text" placeholder="' . esc_attr( $placeholder ) . '">';
	} else {
		echo '<input type="' . esc_attr( $type ) . '" id="' . esc_attr( $key ) . '" name="' . esc_attr( $name ) . '" value="' . esc_attr( (string) $settings[ $key ] ) . '" class="regular-text">';
	}
	if ( '' !== $help ) {
		echo '<p class="description">' . esc_html( $help ) . '</p>';
	}
	echo '</td></tr>';
}

/** A <select> row. */
function agentic_choice( string $key, string $label, array $options, string $help = '' ): void {
	$settings = agentic_settings();
	echo '<tr><th scope="row"><label for="' . esc_attr( $key ) . '">' . esc_html( $label ) . '</label></th><td><select id="' . esc_attr( $key ) . '" name="' . esc_attr( AGENTIC_OPTION . "[$key]" ) . '">';
	foreach ( $options as $value => $text ) {
		echo '<option value="' . esc_attr( $value ) . '"' . selected( $settings[ $key ], $value, false ) . '>' . esc_html( $text ) . '</option>';
	}
	echo '</select>';
	if ( '' !== $help ) {
		echo '<p class="description">' . esc_html( $help ) . '</p>';
	}
	echo '</td></tr>';
}

function agentic_settings_page(): void {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	echo '<div class="wrap"><h1>Agentic Chat</h1>';
	echo '<p>Put the chat on any page with the <code>[agentic_chat]</code> shortcode or the <strong>Agentic chat</strong> block.</p>';
	echo '<form method="post" action="options.php">';
	settings_fields( 'agentic_components' );

	echo '<h2>Where answers come from</h2><table class="form-table" role="presentation">';
	agentic_choice(
		'mode',
		'Mode',
		array(
			'endpoint' => 'Endpoint: the browser calls my chat server',
			'proxy'    => 'Proxy: this site forwards to my chat server',
			'direct'   => 'Direct: this site calls a model provider',
		)
	);
	agentic_field( 'endpoint', 'Chat server URL', 'Endpoint and proxy modes. Such as https://chat.example.com/chat. In endpoint mode, the server must allow this site in its AGENTIC_ALLOWED_ORIGINS.', 'url' );
	agentic_field( 'backend_token', 'Chat server token', 'Proxy mode, optional. Sent to your chat server as "Authorization: Bearer ..."; visitors never see it.', 'secret' );
	agentic_choice( 'provider', 'Provider', array( 'anthropic' => 'Anthropic (Claude)', 'openai_compatible' => 'OpenAI-compatible API' ), 'Direct mode.' );
	agentic_field( 'api_key', 'API key', 'Direct mode. Stored in this site\'s database and only ever sent to the provider.', 'secret' );
	agentic_field( 'base_url', 'API base URL', 'Direct mode with an OpenAI-compatible provider. Such as https://api.openai.com/v1.', 'url' );
	agentic_field( 'model', 'Model', 'Direct mode. Such as claude-opus-5-5.' );
	agentic_field( 'system', 'Instructions', 'Direct mode. What the model is told before every conversation.', 'textarea' );
	agentic_field( 'rate_limit', 'Messages per visitor per hour', 'Proxy and direct modes. Every answer costs money; 0 means no limit.', 'number' );
	echo '</table>';

	echo '<h2>How the chat looks</h2><table class="form-table" role="presentation">';
	agentic_field( 'title', 'Title' );
	agentic_field( 'subtitle', 'Subtitle' );
	agentic_field( 'welcome_title', 'Welcome heading' );
	agentic_field( 'welcome_body', 'Welcome text', '', 'textarea' );
	agentic_field( 'suggestions', 'Suggested questions', 'One per line. Shown on the welcome screen.', 'textarea' );
	agentic_field( 'accent', 'Accent colour', 'Any CSS colour, such as #0f766e. Every other colour is worked out from it.' );
	agentic_field( 'placeholder', 'Input placeholder' );
	agentic_field( 'banner', 'Banner', 'Always on screen above the conversation, such as "Not for emergencies."' );
	agentic_field( 'footer', 'Small print', 'Shown under the input.' );
	echo '</table>';

	submit_button();
	echo '</form></div>';
}
