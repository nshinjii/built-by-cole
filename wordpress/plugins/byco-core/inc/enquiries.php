<?php
/**
 * Enquiry form: checks on the server, saves every enquiry in the dashboard, then emails it.
 * Works without JavaScript.
 *
 * @package Byco
 */

defined( 'ABSPATH' ) || exit;

add_action( 'init', 'byco_register_enquiries' );

function byco_register_enquiries(): void {
	$admin = 'manage_options';
	register_post_type(
		'byco_enquiry',
		array(
			'labels'              => array(
				'name'          => 'Enquiries',
				'singular_name' => 'Enquiry',
				'edit_item'     => 'Enquiry',
				'not_found'     => 'No enquiries yet',
				'all_items'     => 'All enquiries',
			),
			'public'              => false,
			'publicly_queryable'  => false,
			'exclude_from_search' => true,
			'show_ui'             => true,
			'show_in_rest'        => false,
			'menu_icon'           => 'dashicons-email-alt',
			'menu_position'       => 21,
			'supports'            => array( 'title' ),
			'map_meta_cap'        => false,
			'capabilities'        => array(
				'edit_post'              => $admin,
				'read_post'              => $admin,
				'delete_post'            => $admin,
				'edit_posts'             => $admin,
				'edit_others_posts'      => $admin,
				'delete_posts'           => $admin,
				'delete_others_posts'    => $admin,
				'delete_private_posts'   => $admin,
				'delete_published_posts' => $admin,
				'edit_private_posts'     => $admin,
				'edit_published_posts'   => $admin,
				'publish_posts'          => $admin,
				'read_private_posts'     => $admin,
				'create_posts'           => 'do_not_allow',
			),
		)
	);
}

/** What someone can ask for. Keys double as ?need= values in links. */
function byco_needs(): array {
	return array(
		'website'  => 'A new website',
		'redesign' => 'A better version of my current site',
		'videos'   => 'Short videos',
		'both'     => 'A website and videos',
		'not-sure' => 'Not sure yet',
	);
}

/** Plan names and thumbnail packs that links can carry into the form. */
function byco_topics(): array {
	$topics = array();
	foreach ( byco_setting( 'plans' ) as $key => $plan ) {
		$topics[ $key ] = $plan['name'] . ' website plan';
	}
	return $topics + array(
		'custom'       => 'Custom website',
		'care'         => 'Priority Care',
		'one-video'    => 'One video',
		'video-pack'   => '4 videos a month',
		'launch-video' => 'Website with a launch video',
		'thumbnails'   => 'Thumbnails',
	);
}

/** State of the current request's form, shared by every form on the page. */
function byco_form_state( ?array $set = null ): array {
	static $state = null;
	if ( null !== $set ) {
		$state = $set;
	}
	if ( null === $state ) {
		$need  = isset( $_GET['need'] ) ? sanitize_title( wp_unslash( $_GET['need'] ) ) : '';
		$topic = array_key_exists( $need, byco_topics() ) ? $need : '';
		if ( in_array( $topic, array( 'one-video', 'video-pack' ), true ) ) {
			$need = 'videos';
		} elseif ( 'launch-video' === $topic ) {
			$need = 'both';
		} elseif ( 'thumbnails' === $topic || 'care' === $topic ) {
			$need = 'not-sure';
		} elseif ( $topic ) {
			$need = 'website';
		}
		$like  = isset( $_GET['like'] ) ? get_page_by_path( sanitize_title( wp_unslash( $_GET['like'] ) ), OBJECT, 'byco_project' ) : null;
		$state = array(
			'values' => array(
				'name'    => '',
				'contact' => '',
				'need'    => array_key_exists( $need, byco_needs() ) ? $need : 'website',
				'message' => '',
				'topic'   => $topic,
				'like'    => $like && 'publish' === $like->post_status ? $like->post_name : '',
			),
			'errors' => array(),
			'notice' => '',
		);
	}
	return $state;
}

/** Returns field => message for anything that needs fixing. */
function byco_check_enquiry( array $v ): array {
	$errors = array();
	if ( '' === $v['name'] ) {
		$errors['name'] = 'Add your name so I know who to reply to.';
	} elseif ( mb_strlen( $v['name'] ) > 100 ) {
		$errors['name'] = 'That name is too long. Keep it under 100 characters.';
	}
	$digits = strlen( (string) preg_replace( '/\D/', '', $v['contact'] ) );
	$phone  = preg_match( '/^[\d\s+().-]+$/', $v['contact'] ) && $digits >= 10 && $digits <= 15;
	if ( ! is_email( $v['contact'] ) && ! $phone ) {
		$errors['contact'] = 'Add an email address or a full phone number so I can reply.';
	}
	if ( ! array_key_exists( $v['need'], byco_needs() ) ) {
		$errors['need'] = 'Choose what you need. "Not sure yet" is fine.';
	}
	if ( mb_strlen( $v['message'] ) < 10 ) {
		$errors['message'] = 'Tell me a little about your business. A sentence is enough.';
	} elseif ( mb_strlen( $v['message'] ) > 3000 ) {
		$errors['message'] = 'That message is too long. Keep it under 3,000 characters.';
	}
	return $errors;
}

function byco_post_text( string $key, bool $lines = false ): string {
	// Nonce is checked in byco_handle_enquiry() before anything is saved or sent.
	$raw = isset( $_POST[ $key ] ) && is_string( $_POST[ $key ] ) ? wp_unslash( $_POST[ $key ] ) : ''; // phpcs:ignore
	return trim( $lines ? sanitize_textarea_field( $raw ) : sanitize_text_field( $raw ) );
}

add_action( 'template_redirect', 'byco_handle_enquiry', 0 );

function byco_handle_enquiry(): void {
	if ( 'POST' !== ( $_SERVER['REQUEST_METHOD'] ?? '' ) || ! isset( $_POST['byco_enquiry'] ) ) {
		return;
	}
	nocache_headers();

	$values = array(
		'name'    => byco_post_text( 'byco_name' ),
		'contact' => byco_post_text( 'byco_contact' ),
		'need'    => sanitize_key( byco_post_text( 'byco_need' ) ),
		'message' => byco_post_text( 'byco_message', true ),
		'topic'   => sanitize_key( byco_post_text( 'byco_topic' ) ),
		'like'    => sanitize_title( byco_post_text( 'byco_like' ) ),
	);
	$values['topic'] = array_key_exists( $values['topic'], byco_topics() ) ? $values['topic'] : '';

	$stop = static function ( array $errors, string $notice ) use ( $values ) {
		status_header( 422 );
		byco_form_state( compact( 'values', 'errors', 'notice' ) );
	};

	if ( ! wp_verify_nonce( byco_post_text( 'byco_nonce' ), 'byco_enquiry' ) ) {
		$stop( array(), 'This page had been open a while, so nothing was sent. Your answers are still here. Press send again.' );
		return;
	}
	// Real visitors never see this field. Bots that fill it get the same thank-you page and nothing is stored.
	if ( '' !== byco_post_text( 'byco_website_confirm' ) ) {
		wp_safe_redirect( home_url( '/thanks/' ), 303 );
		exit;
	}
	$errors = byco_check_enquiry( $values );
	if ( $errors ) {
		$stop( $errors, 'Nothing has been sent yet. Fix the fields marked below and send it again.' );
		return;
	}
	$ip    = sanitize_text_field( wp_unslash( $_SERVER['REMOTE_ADDR'] ?? '' ) );
	$key   = 'byco_rate_' . substr( hash_hmac( 'sha256', $ip, wp_salt() ), 0, 32 );
	$count = (int) get_transient( $key );
	if ( $count >= 5 ) {
		$stop( array(), 'That is a lot of messages in one hour. Send me a WhatsApp or call instead.' );
		return;
	}
	set_transient( $key, $count + 1, HOUR_IN_SECONDS );

	$lines = array(
		'Name'     => $values['name'],
		'Reply to' => $values['contact'],
		'Needs'    => byco_needs()[ $values['need'] ],
	);
	if ( $values['topic'] ) {
		$lines['Picked'] = byco_topics()[ $values['topic'] ];
	}
	if ( $values['like'] ) {
		$lines['Liked'] = $values['like'];
	}
	$body = '';
	foreach ( $lines as $label => $line ) {
		$body .= "$label: $line\n";
	}
	$body .= "\n" . $values['message'] . "\n";

	$id = wp_insert_post(
		wp_slash(
			array(
				'post_type'    => 'byco_enquiry',
				'post_status'  => 'private',
				'post_title'   => $values['name'] . ', ' . byco_needs()[ $values['need'] ],
				'post_content' => $body,
			)
		),
		true
	);
	$headers = is_email( $values['contact'] ) ? array( 'Reply-To: ' . sanitize_email( $values['contact'] ) ) : array();
	$error   = '';
	$catch   = static function ( $e ) use ( &$error ) {
		$error = $e->get_error_message();
	};
	add_action( 'wp_mail_failed', $catch );
	$sent = wp_mail( byco_enquiry_email(), 'New enquiry from ' . $values['name'], $body, $headers );
	if ( ! is_wp_error( $id ) ) {
		update_post_meta( $id, '_byco_emailed', $sent ? '1' : '0' );
		if ( $error ) {
			update_post_meta( $id, '_byco_email_error', sanitize_text_field( $error ) );
		}
	}
	if ( is_wp_error( $id ) && ! $sent ) {
		$stop( array(), 'Your message did not send. Send it to me on WhatsApp instead.' );
		return;
	}
	wp_safe_redirect( home_url( '/thanks/' ), 303 );
	exit;
}

add_action(
	'add_meta_boxes_byco_enquiry',
	static function () {
		add_meta_box(
			'byco-enquiry',
			'Message',
			static function ( WP_Post $post ) {
				echo '<div style="font-size:14px;white-space:pre-wrap">' . esc_html( $post->post_content ) . '</div>';
				if ( '0' === get_post_meta( $post->ID, '_byco_emailed', true ) ) {
					echo '<p><strong>This one could not be emailed to you, so it is only here.</strong></p>';
				}
			},
			'byco_enquiry',
			'normal',
			'high'
		);
	}
);

add_filter(
	'manage_byco_enquiry_posts_columns',
	static fn( $columns ) => array(
		'cb'           => $columns['cb'],
		'title'        => 'From',
		'byco_contact' => 'Message',
		'date'         => 'Received',
	)
);
add_action(
	'manage_byco_enquiry_posts_custom_column',
	static function ( string $column, int $id ) {
		if ( 'byco_contact' === $column ) {
			echo esc_html( wp_trim_words( get_post_field( 'post_content', $id ), 30 ) );
		}
	},
	10,
	2
);

/** The privacy page promises enquiries are deleted within 12 months, so old ones are removed daily. */
add_action(
	'byco_tidy_enquiries',
	static function () {
		$old = get_posts(
			array(
				'post_type'      => 'byco_enquiry',
				'post_status'    => 'any',
				'posts_per_page' => 50,
				'fields'         => 'ids',
				'date_query'     => array( array( 'before' => '12 months ago' ) ),
			)
		);
		foreach ( $old as $id ) {
			wp_delete_post( $id, true );
		}
	}
);
add_action(
	'init',
	static function () {
		if ( ! wp_next_scheduled( 'byco_tidy_enquiries' ) ) {
			wp_schedule_event( time() + DAY_IN_SECONDS, 'daily', 'byco_tidy_enquiries' );
		}
	}
);
register_deactivation_hook( BYCO_FILE, static fn() => wp_clear_scheduled_hook( 'byco_tidy_enquiries' ) );

// Tells connected tools whether recent enquiries were handed to the mail server. No visitor details are returned.
add_action(
	'wp_abilities_api_init',
	static function () {
		wp_register_ability(
			'byco/check-enquiry-email',
			array(
				'label'               => 'Check enquiry email',
				'description'         => 'For the last ten enquiries: when each arrived, whether the site could send its email, and any error. Names and messages are left out.',
				'category'            => 'site',
				'output_schema'       => array( 'type' => 'array' ),
				'permission_callback' => static fn() => current_user_can( 'manage_options' ),
				'execute_callback'    => static fn() => array_map(
					static fn( $post ) => array(
						'date'  => $post->post_date_gmt,
						'sent'  => '1' === get_post_meta( $post->ID, '_byco_emailed', true ),
						'error' => (string) get_post_meta( $post->ID, '_byco_email_error', true ),
					),
					get_posts(
						array(
							'post_type'   => 'byco_enquiry',
							'post_status' => 'private',
							'numberposts' => 10,
						)
					)
				),
				'meta'                => array(
					'annotations' => array( 'readonly' => true, 'destructive' => false, 'idempotent' => true ),
					'public'      => true,
				),
			)
		);
	}
);
