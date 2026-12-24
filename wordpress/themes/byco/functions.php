<?php
/**
 * Byco theme.
 *
 * @package Byco
 */

defined( 'ABSPATH' ) || exit;

function byco_theme_version( string $file ): string {
	return (string) filemtime( get_theme_file_path( $file ) );
}

add_action(
	'after_setup_theme',
	static function () {
		add_theme_support( 'post-thumbnails' );
		add_editor_style( 'assets/css/site.css' );
		remove_theme_support( 'core-block-patterns' );
	}
);

add_action(
	'wp_enqueue_scripts',
	static function () {
		wp_enqueue_style( 'byco', get_theme_file_uri( 'assets/css/site.css' ), array(), byco_theme_version( 'assets/css/site.css' ) );
		wp_enqueue_script(
			'byco',
			get_theme_file_uri( 'assets/js/site.js' ),
			array(),
			byco_theme_version( 'assets/js/site.js' ),
			array(
				'strategy'  => 'defer',
				'in_footer' => true,
			)
		);
	}
);

add_action(
	'wp_head',
	static function () {
		foreach ( array( 'archivo', 'rubik' ) as $font ) {
			echo '<link rel="preload" href="' . esc_url( get_theme_file_uri( "assets/fonts/$font-latin.woff2" ) ) . '" as="font" type="font/woff2" crossorigin>' . "\n";
		}
		echo '<meta name="theme-color" content="#ffffff">' . "\n";
		if ( ! has_site_icon() ) {
			echo '<link rel="icon" href="' . esc_url( get_theme_file_uri( 'assets/img/favicon.svg' ) ) . '" type="image/svg+xml">' . "\n";
			echo '<link rel="icon" href="' . esc_url( get_theme_file_uri( 'assets/img/favicon-32.png' ) ) . '" sizes="32x32">' . "\n";
			echo '<link rel="apple-touch-icon" href="' . esc_url( get_theme_file_uri( 'assets/img/apple-touch-icon.png' ) ) . '">' . "\n";
		}
	},
	1
);

// Nothing on the site uses the emoji script or the version tag.
remove_action( 'wp_head', 'print_emoji_detection_script', 7 );
remove_action( 'wp_print_styles', 'print_emoji_styles' );
remove_action( 'wp_enqueue_scripts', 'wp_enqueue_emoji_styles' );
remove_action( 'wp_head', 'wp_generator' );

add_action(
	'init',
	static function () {
		register_block_pattern_category( 'byco', array( 'label' => 'Byco' ) );
	}
);

/** Black or forest green panel at the top of each main page. The CSS does the rest. */
add_filter(
	'body_class',
	static function ( array $classes ): array {
		$tops = array(
			'websites'     => 'green',
			'prices'       => 'ink',
			'videos'       => 'ink',
			'about'        => 'green',
			'contact'      => 'ink',
			'thumbnails'   => 'green',
			'porthcawl'    => 'green',
			'bridgend'     => 'ink',
			'website-cost' => 'green',
		);
		if ( is_post_type_archive( 'byco_project' ) || is_404() ) {
			$classes[] = 'top-ink';
		} elseif ( is_page() ) {
			$slug = get_post_field( 'post_name', get_queried_object_id() );
			if ( isset( $tops[ $slug ] ) ) {
				$classes[] = 'top-' . $tops[ $slug ];
			}
		}
		return $classes;
	}
);
