<?php
/**
 * The chat box. Visitors ask, and it answers from replies written in advance.
 * Matching happens in the visitor's browser, so nothing they type is sent or saved.
 *
 * Built-in replies: chat/replies.txt. Replies added in WordPress (Chat replies) win over them.
 *
 * @package Byco
 */

defined( 'ABSPATH' ) || exit;

add_action(
	'init',
	static function () {
		register_post_type(
			'byco_reply',
			array(
				'labels'       => array(
					'name'          => 'Chat replies',
					'singular_name' => 'Chat reply',
					'add_new_item'  => 'Add chat reply',
					'edit_item'     => 'Edit chat reply',
					'not_found'     => 'No replies of your own yet. The built-in ones are already working.',
				),
				'public'       => false,
				'show_ui'      => true,
				'menu_icon'    => 'dashicons-format-chat',
				'supports'     => array( 'title' ),
				'map_meta_cap' => true,
			)
		);
	}
);

add_filter(
	'enter_title_here',
	static fn( string $text, WP_Post $post ) => 'byco_reply' === $post->post_type ? 'The question, for example: Do you make menus?' : $text,
	10,
	2
);

add_action(
	'add_meta_boxes_byco_reply',
	static function () {
		add_meta_box( 'byco-reply', 'Reply', 'byco_reply_box', 'byco_reply', 'normal', 'high' );
	}
);

function byco_reply_box( WP_Post $post ): void {
	wp_nonce_field( 'byco_reply', 'byco_reply_nonce' );
	$answer = (string) get_post_meta( $post->ID, '_byco_answer', true );
	$words  = (string) get_post_meta( $post->ID, '_byco_words', true );
	?>
	<p><label for="byco-answer"><strong>What the chat says</strong></label><br>
	<textarea id="byco-answer" name="byco_answer" class="large-text" rows="4"><?php echo esc_textarea( $answer ); ?></textarea></p>
	<p><label for="byco-words"><strong>Other words people might use</strong></label><br>
	<input id="byco-words" name="byco_words" class="large-text" value="<?php echo esc_attr( $words ); ?>"></p>
	<p>To replace a built-in reply, use exactly the same question as the title.</p>
	<details><summary>Show the built-in questions</summary><ul style="columns:2">
		<?php foreach ( byco_builtin_replies() as $reply ) : ?>
			<li><?php echo esc_html( $reply['q'] ); ?></li>
		<?php endforeach; ?>
	</ul></details>
	<?php
}

add_action(
	'save_post_byco_reply',
	static function ( int $id ) {
		if ( ! isset( $_POST['byco_reply_nonce'] ) || ! wp_verify_nonce( sanitize_key( $_POST['byco_reply_nonce'] ), 'byco_reply' ) || ! current_user_can( 'edit_post', $id ) ) {
			return;
		}
		update_post_meta( $id, '_byco_answer', sanitize_textarea_field( wp_unslash( $_POST['byco_answer'] ?? '' ) ) );
		update_post_meta( $id, '_byco_words', sanitize_text_field( wp_unslash( $_POST['byco_words'] ?? '' ) ) );
	}
);

/** Fills in prices and contact details, so replies always match the rest of the site. */
function byco_chat_tokens(): array {
	$s   = byco_settings();
	$out = array(
		'{phone}' => $s['phone'],
		'{email}' => $s['email'],
		'{offer}' => $s['offer_on'] ? 'Yes. ' . $s['offer_text'] : 'Not right now. The prices on the site are the prices.',
	);
	foreach ( $s['plans'] as $key => $plan ) {
		foreach ( array( 'setup', 'monthly', 'yearly', 'renew', 'days', 'rev', 'hours' ) as $field ) {
			$out[ '{' . $key . '.' . $field . '}' ] = (string) $plan[ $field ];
		}
	}
	return $out;
}

/** Turns a button name such as "prices" or "quote:pro" into a label and address. */
function byco_chat_link( string $name ): ?array {
	list( $page, $need ) = array_pad( explode( ':', $name, 2 ), 2, '' );
	if ( 'wa' === $page ) {
		return array( 'WhatsApp Cole', byco_whatsapp_url( 'Hi Cole, I have a question about ' ) );
	}
	if ( 'call' === $page ) {
		return array( 'Call Cole', byco_tel_url() );
	}
	if ( 'contact' === $page || 'quote' === $page ) {
		return array( 'Get a quote', home_url( '/contact/' . ( $need ? '?need=' . $need : '' ) ) );
	}
	$pages = array(
		'prices'     => array( 'See prices', '/prices/' ),
		'work'       => array( 'See my work', '/work/' ),
		'sg0hann'    => array( 'See sg0hann', '/work/sg0hann/' ),
		'nshinji'    => array( 'See nshinji media', '/work/nshinji-media/' ),
		'websites'   => array( 'About websites', '/websites/' ),
		'videos'     => array( 'About videos', '/videos/' ),
		'thumbnails' => array( 'Thumbnails', '/thumbnails/' ),
		'about'      => array( 'About me', '/about/' ),
		'cost'       => array( 'What websites cost', '/website-cost/' ),
		'porthcawl'  => array( 'Porthcawl', '/porthcawl/' ),
		'bridgend'   => array( 'Bridgend', '/bridgend/' ),
		'privacy'    => array( 'Privacy policy', '/privacy/' ),
		'terms'      => array( 'Read the terms', '/terms/' ),
	);
	return isset( $pages[ $page ] ) ? array( $pages[ $page ][0], home_url( $pages[ $page ][1] ) ) : null;
}

function byco_builtin_replies(): array {
	$offer = (bool) byco_setting( 'offer_on' );
	$plans = byco_setting( 'plans' );
	$part  = '';
	$out   = array();
	foreach ( (array) file( BYCO_DIR . 'chat/replies.txt', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES ) as $line ) {
		if ( str_starts_with( $line, '## ' ) ) {
			$part = substr( $line, 3 );
		}
		$parts = array_map( 'trim', explode( ' | ', $line ) );
		if ( '#' === $line[0] || count( $parts ) < 3 || ( ! $offer && str_contains( $parts[0], 'launch offer' ) ) ) {
			continue;
		}
		$links = array();
		foreach ( preg_split( '/\s+/', $parts[3] ?? '', -1, PREG_SPLIT_NO_EMPTY ) as $name ) {
			$link = byco_chat_link( $name );
			if ( $link ) {
				$links[] = $link;
			}
		}
		$answer = strtr( $parts[2], byco_chat_tokens() );
		// People who name their trade nearly always want a price too.
		if ( 'Kinds of business' === $part && preg_match( '/quote:(starter|business|pro)/', $parts[3], $m ) ) {
			$plan    = $plans[ $m[1] ];
			$answer .= sprintf( ' %s is £%d a month plus £%d to build.', $plan['name'], $plan['monthly'], $plan['setup'] );
		}
		$out[] = array(
			'q' => $parts[0],
			'w' => $parts[1],
			'a' => $answer,
			'l' => $links,
		);
	}
	return $out;
}

function byco_all_replies(): array {
	$all = array();
	foreach ( byco_builtin_replies() as $reply ) {
		$all[ strtolower( $reply['q'] ) ] = $reply;
	}
	$own = get_posts(
		array(
			'post_type'      => 'byco_reply',
			'post_status'    => 'publish',
			'posts_per_page' => 300,
		)
	);
	foreach ( $own as $post ) {
		$answer = (string) get_post_meta( $post->ID, '_byco_answer', true );
		if ( '' === $answer ) {
			continue;
		}
		$key         = strtolower( $post->post_title );
		$all[ $key ] = array(
			'q' => $post->post_title,
			'w' => trim( get_post_meta( $post->ID, '_byco_words', true ) . ' ' . ( $all[ $key ]['w'] ?? '' ) ),
			'a' => strtr( $answer, byco_chat_tokens() ),
			'l' => $all[ $key ]['l'] ?? array( byco_chat_link( 'contact' ) ),
		);
	}
	return array_values( $all );
}

add_action(
	'rest_api_init',
	static function () {
		register_rest_route(
			'byco/v1',
			'/replies',
			array(
				'methods'             => 'GET',
				'permission_callback' => '__return_true',
				'callback'            => static function () {
					$response = new WP_REST_Response( byco_all_replies() );
					$response->header( 'Cache-Control', 'public, max-age=300' );
					return $response;
				},
			)
		);
	}
);

add_action(
	'wp_enqueue_scripts',
	static function () {
		if ( ! byco_setting( 'chat_on' ) ) {
			return;
		}
		wp_enqueue_script(
			'byco-chat',
			BYCO_URL . 'assets/chat.js',
			array(),
			(string) filemtime( BYCO_DIR . 'assets/chat.js' ),
			array(
				'strategy'  => 'defer',
				'in_footer' => true,
			)
		);
		$config = array(
			'replies'  => rest_url( 'byco/v1/replies' ),
			'css'      => BYCO_URL . 'assets/chat.css?ver=' . filemtime( BYCO_DIR . 'assets/chat.css' ),
			'whatsapp' => 'https://wa.me/' . byco_setting( 'phone_intl' ),
			'contact'  => home_url( '/contact/' ),
		);
		wp_add_inline_script( 'byco-chat', 'window.bycoChat = ' . wp_json_encode( $config ) . ';', 'before' );
	}
);
