<?php
/**
 * Titles, descriptions, sharing tags and structured data.
 *
 * @package Byco
 */

defined( 'ABSPATH' ) || exit;

// This plugin prints the sharing tags, so stop Jetpack printing a second set.
add_filter( 'jetpack_enable_open_graph', '__return_false' );
add_filter( 'jetpack_seo_meta_tags_enabled', '__return_false' );

function byco_seo_id(): int {
	return is_singular() ? (int) get_queried_object_id() : 0;
}

function byco_seo_archive(): array {
	return array( 'Work: websites I\'ve built | Byco', 'Real websites built by Cole at Byco in Porthcawl. See each one on desktop and phone, and how it was made.' );
}

add_filter(
	'pre_get_document_title',
	static function ( $title ) {
		if ( is_post_type_archive( 'byco_project' ) ) {
			return byco_seo_archive()[0];
		}
		$custom = byco_seo_id() ? get_post_meta( byco_seo_id(), '_byco_seo_title', true ) : '';
		return $custom ? $custom : $title;
	}
);
add_filter( 'document_title_separator', static fn() => '|' );

function byco_seo_description(): string {
	if ( is_post_type_archive( 'byco_project' ) ) {
		return byco_seo_archive()[1];
	}
	$id = byco_seo_id();
	if ( ! $id ) {
		return '';
	}
	$text = (string) get_post_meta( $id, '_byco_seo_desc', true );
	return $text ? $text : wp_strip_all_tags( (string) get_post_field( 'post_excerpt', $id ) );
}

function byco_seo_url(): string {
	if ( is_post_type_archive( 'byco_project' ) ) {
		return (string) get_post_type_archive_link( 'byco_project' );
	}
	return byco_seo_id() ? (string) wp_get_canonical_url( byco_seo_id() ) : '';
}

add_action(
	'wp_head',
	static function () {
		$url  = byco_seo_url();
		$desc = byco_seo_description();
		if ( ! $url ) {
			return;
		}
		if ( is_post_type_archive( 'byco_project' ) ) {
			echo '<link rel="canonical" href="' . esc_url( $url ) . '">' . "\n";
		}
		$image = array( BYCO_URL . 'assets/share.png', 1200, 630 );
		$thumb = is_singular( 'byco_project' ) ? wp_get_attachment_image_src( get_post_thumbnail_id( byco_seo_id() ), 'full' ) : false;
		$image = $thumb ? $thumb : $image;
		$tags  = array(
			'og:type'         => 'website',
			'og:site_name'    => 'Byco',
			'og:locale'       => 'en_GB',
			'og:title'        => wp_get_document_title(),
			'og:description'  => $desc,
			'og:url'          => $url,
			'og:image'        => $image[0],
			'og:image:width'  => (string) $image[1],
			'og:image:height' => (string) $image[2],
		);
		if ( $desc ) {
			echo '<meta name="description" content="' . esc_attr( $desc ) . '">' . "\n";
		}
		foreach ( array_filter( $tags ) as $name => $value ) {
			echo '<meta property="' . esc_attr( $name ) . '" content="' . esc_attr( $value ) . '">' . "\n";
		}
		echo '<meta name="twitter:card" content="summary_large_image">' . "\n";
		echo '<script type="application/ld+json">' . wp_json_encode( byco_schema( $url, $desc ), JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ) . '</script>' . "\n";
	},
	5
);

function byco_schema( string $url, string $desc ): array {
	$home  = home_url( '/' );
	$s     = byco_settings();
	$graph = array(
		array(
			'@type'         => 'ProfessionalService',
			'@id'           => $home . '#business',
			'name'          => 'Byco',
			'alternateName' => 'Built by Cole',
			'description'   => 'Website design, hosting and updates for small businesses, plus short videos for TikTok, Reels and Shorts.',
			'url'           => $home,
			'image'         => BYCO_URL . 'assets/share.png',
			'email'         => $s['email'],
			'telephone'     => '+' . $s['phone_intl'],
			'priceRange'    => '££',
			'address'       => array(
				'@type'           => 'PostalAddress',
				'addressLocality' => 'Porthcawl',
				'addressRegion'   => 'Wales',
				'addressCountry'  => 'GB',
			),
			'areaServed'    => array( 'Porthcawl', 'Bridgend', 'South Wales', 'United Kingdom' ),
			'sameAs'        => array_values( array_filter( array( $s['youtube'], $s['tiktok'], $s['instagram'] ) ) ),
		),
		array(
			'@type'     => 'WebSite',
			'@id'       => $home . '#website',
			'name'      => 'Byco',
			'url'       => $home,
			'publisher' => array( '@id' => $home . '#business' ),
		),
	);
	if ( is_page( 'prices' ) ) {
		foreach ( $s['plans'] as $plan ) {
			$graph[] = array(
				'@type'         => 'Offer',
				'name'          => $plan['name'] . ' website plan',
				'price'         => (string) $plan['monthly'],
				'priceCurrency' => 'GBP',
				'description'   => $plan['size'] . ', per month with hosting and updates, plus a one-off £' . $plan['setup'] . ' setup.',
				'seller'        => array( '@id' => $home . '#business' ),
			);
		}
	}
	if ( is_singular( 'byco_project' ) ) {
		$p       = byco_project( byco_seo_id() );
		$graph[] = array_filter(
			array(
				'@type'       => 'CreativeWork',
				'name'        => $p['title'],
				'description' => $desc,
				'url'         => $url,
				'sameAs'      => $p['url'],
				'creator'     => array( '@id' => $home . '#business' ),
			)
		);
		$graph[] = array(
			'@type'           => 'BreadcrumbList',
			'itemListElement' => array(
				array( '@type' => 'ListItem', 'position' => 1, 'name' => 'Work', 'item' => get_post_type_archive_link( 'byco_project' ) ),
				array( '@type' => 'ListItem', 'position' => 2, 'name' => $p['title'], 'item' => $url ),
			),
		);
	}
	return array(
		'@context' => 'https://schema.org',
		'@graph'   => $graph,
	);
}

// The thank-you page is only useful after sending the form.
add_filter(
	'wp_robots',
	static function ( array $robots ) {
		if ( is_page( 'thanks' ) ) {
			$robots['noindex'] = true;
		}
		return $robots;
	}
);
add_filter( 'wp_sitemaps_add_provider', static fn( $provider, $name ) => 'users' === $name ? false : $provider, 10, 2 );
add_filter(
	'wp_sitemaps_posts_query_args',
	static function ( array $args, string $type ) {
		$thanks = 'page' === $type ? get_page_by_path( 'thanks' ) : null;
		if ( $thanks ) {
			$args['post__not_in'] = array_merge( $args['post__not_in'] ?? array(), array( $thanks->ID ) );
		}
		return $args;
	},
	10,
	2
);

add_action(
	'add_meta_boxes',
	static function () {
		add_meta_box(
			'byco-seo',
			'Google title and description',
			static function ( WP_Post $post ) {
				wp_nonce_field( 'byco_seo_' . $post->ID, 'byco_seo_nonce' );
				$title = get_post_meta( $post->ID, '_byco_seo_title', true );
				$desc  = get_post_meta( $post->ID, '_byco_seo_desc', true );
				echo '<p><label for="byco-seo-title">Title, about 60 characters</label><br><input class="large-text" id="byco-seo-title" name="byco_seo_title" value="' . esc_attr( $title ) . '"></p>';
				echo '<p><label for="byco-seo-desc">Description, about 155 characters</label><br><textarea class="large-text" rows="3" id="byco-seo-desc" name="byco_seo_desc">' . esc_textarea( $desc ) . '</textarea></p>';
			},
			array( 'page', 'post', 'byco_project' ),
			'normal'
		);
	}
);
add_action(
	'save_post',
	static function ( int $post_id ) {
		$nonce = isset( $_POST['byco_seo_nonce'] ) ? sanitize_text_field( wp_unslash( $_POST['byco_seo_nonce'] ) ) : '';
		if ( ! wp_verify_nonce( $nonce, 'byco_seo_' . $post_id ) || ! current_user_can( 'edit_post', $post_id ) ) {
			return;
		}
		update_post_meta( $post_id, '_byco_seo_title', sanitize_text_field( wp_unslash( $_POST['byco_seo_title'] ?? '' ) ) );
		update_post_meta( $post_id, '_byco_seo_desc', sanitize_textarea_field( wp_unslash( $_POST['byco_seo_desc'] ?? '' ) ) );
	}
);

/* Login names stay private: no author pages, and no user list for visitors. */
add_action(
	'template_redirect',
	static function () {
		if ( is_author() ) {
			wp_safe_redirect( home_url( '/' ), 301 );
			exit;
		}
	},
	1
);
add_filter(
	'redirect_canonical',
	static fn( $url ) => isset( $_GET['author'] ) ? home_url( '/' ) : $url
);
add_filter(
	'rest_endpoints',
	static function ( array $endpoints ): array {
		if ( ! is_user_logged_in() ) {
			unset( $endpoints['/wp/v2/users'], $endpoints['/wp/v2/users/(?P<id>[\d]+)'] );
		}
		return $endpoints;
	}
);
