<?php
/**
 * Plugin Name:       Agentic Components Chat
 * Description:       An AI chat for any page, as a shortcode or a block. Answers come from your own chat server, or from a model provider through this site.
 * Version:           0.1.0
 * Requires at least: 6.5
 * Requires PHP:      8.1
 * License:           GPL-2.0-or-later
 *
 * How the pieces fit:
 *   assets/              the <agentic-chat> web component, copied unchanged from client/ (run `pnpm sync:wordpress`)
 *   includes/settings.php    the settings page: where answers come from, and how the chat looks
 *   includes/embed.php       the [agentic_chat] shortcode and the "Agentic chat" block
 *   includes/proxy.php       the /wp-json/agentic/v1/chat route, for the "proxy" and "direct" modes
 *   includes/class-stream-relay.php   turns a model provider's stream into protocol events (plain PHP, no WordPress)
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit; // Loaded only by WordPress, never on its own.
}

define( 'AGENTIC_COMPONENTS_FILE', __FILE__ );
define( 'AGENTIC_COMPONENTS_VERSION', '0.1.0' );

require_once __DIR__ . '/includes/class-stream-relay.php';
require_once __DIR__ . '/includes/settings.php';
require_once __DIR__ . '/includes/embed.php';
require_once __DIR__ . '/includes/proxy.php';
