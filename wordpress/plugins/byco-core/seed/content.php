<?php
/**
 * Starting content. Only used once, on first setup. After that, edit everything in WordPress.
 *
 * @package Byco
 */

defined( 'ABSPATH' ) || exit;

/* Small helpers that write normal WordPress blocks. */
function byco_p( string $html, string $class = '' ): string {
	$attr = $class ? ' {"className":"' . $class . '"}' : '';
	$cls  = $class ? ' class="' . $class . '"' : '';
	return "<!-- wp:paragraph$attr -->\n<p$cls>$html</p>\n<!-- /wp:paragraph -->\n\n";
}
function byco_h( string $html, int $level = 2, string $class = '' ): string {
	$attr = array_filter( array( 'level' => 2 === $level ? null : $level, 'className' => $class ) );
	$json = $attr ? ' ' . wp_json_encode( $attr ) : '';
	return "<!-- wp:heading$json -->\n<h$level class=\"" . trim( 'wp-block-heading ' . $class ) . "\">$html</h$level>\n<!-- /wp:heading -->\n\n";
}
function byco_group( string $class, string $inner, array $more = array() ): string {
	$attr  = array( 'className' => $class ) + $more + array( 'layout' => array( 'type' => 'default' ) );
	$align = isset( $more['align'] ) ? ' align' . $more['align'] : '';
	$tag   = $more['tagName'] ?? 'div';
	$color = isset( $more['textColor'] ) ? " has-{$more['textColor']}-color has-text-color" : '';
	$id    = isset( $more['anchor'] ) ? ' id="' . $more['anchor'] . '"' : '';
	unset( $attr['anchor'] ); // The editor reads the anchor from the id attribute.
	return '<!-- wp:group ' . wp_json_encode( $attr ) . " -->\n<$tag$id class=\"wp-block-group$align $class$color\">" . trim( $inner ) . "</$tag>\n<!-- /wp:group -->\n\n";
}
function byco_section( string $class, string $inner, array $more = array() ): string {
	return byco_group( $class, $inner, $more + array( 'tagName' => 'section', 'align' => 'full', 'layout' => array( 'type' => 'constrained', 'contentSize' => '72rem' ) ) );
}
function byco_ul( array $items ): string {
	$out = "<!-- wp:list {\"className\":\"tick-list\"} -->\n<ul class=\"wp-block-list tick-list\">";
	foreach ( $items as $item ) {
		$out .= "<!-- wp:list-item -->\n<li>$item</li>\n<!-- /wp:list-item -->";
	}
	return $out . "</ul>\n<!-- /wp:list -->\n\n";
}
function byco_faq( array $items ): string {
	$out = '';
	foreach ( $items as $q => $a ) {
		$out .= "<!-- wp:details -->\n<details class=\"wp-block-details\"><summary>$q</summary>" . trim( byco_p( $a ) ) . "</details>\n<!-- /wp:details -->\n\n";
	}
	return $out;
}
function byco_table( array $head, array $rows ): string {
	$row = static fn( array $cells, string $tag ) => '<tr>' . implode( '', array_map( static fn( $c ) => "<$tag>$c</$tag>", $cells ) ) . '</tr>';
	$out = '<!-- wp:table {"hasFixedLayout":false,"className":"stack-table"} -->' . "\n" . '<figure class="wp-block-table stack-table"><table>';
	$out .= $head ? '<thead>' . $row( $head, 'th' ) . '</thead>' : '';
	return $out . '<tbody>' . implode( '', array_map( static fn( $r ) => $row( $r, 'td' ), $rows ) ) . "</tbody></table></figure>\n<!-- /wp:table -->\n\n";
}
function byco_img( int $id, string $caption = '', string $align = 'wide' ): string {
	if ( ! $id ) {
		return '';
	}
	$attr = array( 'id' => $id, 'sizeSlug' => 'full', 'linkDestination' => 'none' ) + ( $align ? array( 'align' => $align ) : array() );
	$cls  = 'wp-block-image' . ( $align ? " align$align" : '' ) . ' size-full';
	$cap  = $caption ? "<figcaption class=\"wp-element-caption\">$caption</figcaption>" : '';
	return '<!-- wp:image ' . wp_json_encode( $attr ) . " -->\n<figure class=\"$cls\"><img src=\"" . esc_url( wp_get_attachment_url( $id ) ) . '" alt="' . esc_attr( get_post_meta( $id, '_wp_attachment_image_alt', true ) ) . "\" class=\"wp-image-$id\"/>$cap</figure>\n<!-- /wp:image -->\n\n";
}
function byco_split( string $left, string $right, string $anchor = '', bool $band = false ): string {
	$more = array( 'align' => $band ? 'full' : 'wide' ) + ( $anchor ? array( 'anchor' => $anchor ) : array() );
	return byco_group( $band ? 'split band' : 'split', byco_group( 'split__a', $left ) . byco_group( 'split__b', $right ), $more );
}
function byco_ask(): string {
	return "<!-- wp:pattern {\"slug\":\"byco/ask\"} /-->\n";
}

function byco_seed_projects(): array {
	return array(
		array(
			'slug'      => 'sg0hann',
			'title'     => 'sg0hann',
			'status'    => 'publish',
			'relation'  => 'client',
			'url'       => 'https://sg0hann.online/',
			'colour'    => '#17573A',
			'summary'   => 'The official site for an OG Fortnite creator. Videos, maps, community links and sponsors, all in one place.',
			'services'  => array( 'Website design', 'Website build', 'Automatic updates' ),
			'seo_title' => 'sg0hann website design case study | Byco',
			'seo_desc'  => 'How Byco built sg0hann.online: a fast creator website with a video library, Fortnite maps and sponsor pages that refreshes itself every hour.',
			'images'    => array(
				'desktop'   => array( 'img/sg0hann-home-desktop.webp', 'sg0hann.online homepage on a desktop, in dark mode, with a featured Fortnite video' ),
				'second'    => array( 'img/sg0hann-light-desktop.webp', 'The same homepage in light mode' ),
				'mobile'    => array( 'img/sg0hann-home-mobile.webp', 'sg0hann.online homepage on a phone' ),
				'full'      => array( 'img/sg0hann-full-page.webp', 'The full sg0hann homepage: featured video, channel figures, popular videos and two Fortnite maps with codes to copy' ),
				'community' => array( 'img/sg0hann-community-desktop.webp', 'Community page linking YouTube, Kick, Discord, TikTok, X and Instagram' ),
				'phone1'    => array( 'img/sg0hann-light-mobile.webp', 'Homepage in light mode on a phone' ),
				'phone2'    => array( 'img/sg0hann-about-mobile.webp', 'About page on a phone' ),
				'phone3'    => array( 'img/sg0hann-sponsors-mobile.webp', 'Sponsors page on a phone' ),
			),
			'content'   => 'byco_case_sg0hann',
		),
		array(
			'slug'      => 'nshinji-media',
			'title'     => 'nshinji media',
			'status'    => 'publish',
			'relation'  => 'own',
			'url'       => 'https://nshinjimedia.co.uk/',
			'colour'    => '#0B0B0C',
			'summary'   => 'The home for my own videos, music and streams. Pick one and it plays on the page.',
			'services'  => array( 'Website design', 'Website build', 'Automatic updates' ),
			'seo_title' => 'nshinji media website design | Byco',
			'seo_desc'  => 'How Byco built nshinjimedia.co.uk: one page for a creator\'s videos, music and streams that updates itself every hour.',
			'images'    => array(
				'desktop' => array( 'img/nshinji-home-desktop.webp', 'nshinjimedia.co.uk on a desktop: a black and white page with a big headline beside a player for videos, music and streams' ),
				'mobile'  => array( 'img/nshinji-home-mobile.webp', 'nshinjimedia.co.uk on a phone' ),
				'full'    => array( 'img/nshinji-full-page.webp', 'The whole nshinji media page: a player, links to YouTube, Twitch and Spotify, a row of tracks, a short about section and questions' ),
				'phone1'  => array( 'img/nshinji-music-mobile.webp', 'The music section on a phone, with track titles sliced like the logo' ),
				'phone2'  => array( 'img/nshinji-questions-mobile.webp', 'Quick answers on a phone, including how to get in touch' ),
			),
			'content'   => 'byco_case_nshinji',
		),
	);
}

function byco_case_sg0hann( array $img ): string {
	return byco_split(
		byco_h( 'What they needed' ),
		byco_p( 'sg0hann makes OG Fortnite tutorials and gameplay on YouTube, streams on Kick and builds their own Fortnite maps. Each of those lives on a different platform, with its own page and its own rules.' )
		. byco_p( 'They needed one official address that covers all of it, works for a fan on a phone, and gives brands somewhere sensible to go.' )
	)
	. byco_img( $img['full'], 'The whole homepage. It opens with the most watched video, because that is what most visitors come for.' )
	. byco_split(
		byco_h( 'What I made' ),
		byco_p( 'A seven-section site with its own look: near-black, a gold name plate and big thumbnails doing the talking.' )
		. byco_ul(
			array(
				'A video library people can search and filter',
				'Pages for two Fortnite maps, with player charts and codes that copy in one tap',
				'Every social and community link in one place',
				'Separate pages for paid promotion and sponsor offers, so brands know what to do',
				'Light and dark versions, picked with one button',
			)
		)
	)
	. byco_img( $img['community'], 'The community page puts every platform behind one link.' )
	. byco_split(
		byco_h( 'The problem it solves' ),
		byco_p( 'Creator sites go out of date fast. New uploads, new numbers, and nobody has time to type them in.' )
		. byco_p( 'So this one updates itself. Every hour it collects the latest videos and channel figures from YouTube and the map stats from Fortnite.gg. sg0hann uploads as normal and the site keeps up.' )
	)
	. byco_group( 'phones', byco_img( $img['phone1'], '', '' ) . byco_img( $img['phone2'], '', '' ) . byco_img( $img['phone3'], '', '' ), array( 'align' => 'wide' ) )
	. byco_split(
		byco_h( 'What they said' ),
		"<!-- wp:quote -->\n<blockquote class=\"wp-block-quote\">" . trim( byco_p( 'Cole cooked. 100% worth it.' ) ) . "<cite>sg0hann, video creator</cite></blockquote>\n<!-- /wp:quote -->\n\n"
		. byco_p( 'The same thinking works for a shop or a trade: lead with what people came for, make the next tap obvious, and don\'t leave the owner with a site they have to babysit.' )
	);
}

function byco_case_nshinji( array $img ): string {
	return byco_split(
		byco_h( 'Why I made it' ),
		byco_p( 'This is my own channel. I post gaming videos, stream on Twitch and release music, and each of those lives on a different app.' )
		. byco_p( 'It used to be a page of links. I rebuilt it as a proper site, so someone who finds one of those things can see the rest.' )
	)
	. byco_img( $img['full'], 'The whole page. It opens with a player, then where to follow, the music, a bit about me and quick answers.' )
	. byco_split(
		byco_h( 'What it does' ),
		byco_ul(
			array(
				'Puts the newest video in the player, and checks YouTube for another every hour',
				'Switches between videos, music and the stream in one place, so nobody has to leave',
				'Only loads YouTube, Spotify and Twitch when you press play, so the page stays quick',
				'Answers the usual questions, and copies a discount code or Discord name with one tap',
			)
		)
		. byco_p( 'It\'s all black and white. The N in the logo is sliced on the same line as the B in Byco, and so are the headline, the video still and the track titles, so you can tell they\'re related.' )
	)
	. byco_group( 'phones', byco_img( $img['mobile'], '', '' ) . byco_img( $img['phone1'], '', '' ) . byco_img( $img['phone2'], '', '' ), array( 'align' => 'wide' ) )
	. byco_split(
		byco_h( 'Where this helps a business' ),
		byco_p( 'If most of your customers find you on Instagram or TikTok, one good page can be the whole job: book, call, find us, see the latest. It\'s what the one-page Starter plan is for.' )
	);
}

function byco_seed_pages(): array {
	$home  = byco_group(
		'hero',
		byco_group(
			'hero__grid',
			byco_group(
				'hero__say',
				"<!-- wp:byco/cut-heading {\"line1\":\"Your website,\",\"line2\":\"sorted.\"} /-->\n\n"
				. byco_p( 'I design and build websites for small businesses in Porthcawl and across South Wales, then host them and keep them up to date for you.', 'hero__lead' )
				. byco_group( 'hero__me', byco_p( '<strong>I\'m Cole.</strong> You message me, I build it, and I\'m still the one who answers when your opening hours change.' ) )
				. "<!-- wp:byco/offer /-->\n\n"
			)
			. "<!-- wp:byco/enquiry-form {\"steps\":true} /-->\n\n"
		),
		array( 'tagName' => 'section', 'align' => 'full' )
	);
	$home .= byco_section( 'work-title', byco_h( 'Sites I\'ve built', 2, 'section__title' ) . byco_p( 'Both are real and live. Open one to see how it was made.' ) );
	$home .= "<!-- wp:byco/projects {\"level\":3} /-->\n\n";
	$row   = static fn( $url, $name, $what, $price ) => byco_group( 'offers__row', byco_h( "<a href=\"$url\">$name</a>", 3 ) . byco_p( $what ) . byco_p( $price, 'offers__price' ) );
	$home .= byco_section(
		'section',
		byco_h( 'What I can do for your business', 2, 'section__title' )
		. byco_group(
			'offers',
			$row( '/websites/', 'New websites', 'A site that shows what you do, what it costs and how to reach you. Designed for phones first, because that\'s where people look you up.', 'From £15 a month, plus £149 to build' )
			. $row( '/websites/#redesign', 'Redesigns', 'Got a site that\'s slow, dated or a pain to change? I\'ll rebuild it and move it over. Your web address stays yours.', 'Moving your site over from £48' )
			. $row( '/websites/#care', 'Hosting and care', 'Hosting, fixes and updates every month. New prices, new photos, new hours: message me and it\'s done.', 'Included in every plan' )
			. $row( '/videos/', 'Short videos', 'Videos up to a minute long for TikTok, Reels and Shorts. Get one, or four a month so there\'s always something to post.', 'From £40 each, or 4 for £140 a month' )
		)
	);
	$step  = static fn( $h, $p, $when ) => byco_group( 'step', byco_h( $h, 3 ) . byco_p( $p ) . byco_p( $when, 'when' ) );
	$home .= byco_section(
		'band',
		byco_h( 'How it works', 2, 'section__title' )
		. byco_group(
			'steps',
			$step( 'Tell me about your business', 'Fill in the form or send me a WhatsApp. A couple of lines is enough. You don\'t need a logo, any text, or to know what hosting means.', 'Takes about 2 minutes' )
			. $step( 'Get a fixed price', 'I\'ll reply with what I\'d build and exactly what it costs. You don\'t pay anything until you say yes.', 'Within 24 hours' )
			. $step( 'Your site goes live', 'Send your photos and details. I build it, you check it, and it goes live. After that I keep it updated.', 'One page takes about 3 days, five pages about 10' )
		)
	);
	$fact  = static fn( $h, $p ) => byco_group( 'fact', byco_h( $h, 3 ) . byco_p( $p ) );
	$home .= byco_section(
		'section why',
		byco_group(
			'why__grid',
			byco_group( 'why__say', byco_h( 'Why work with Byco', 2, 'section__title' ) . byco_p( 'Byco is just me. I make videos and run my own channel too, so I spend a lot of time on what makes someone stop, look and tap.' ) )
			. byco_group(
				'facts',
				$fact( 'The price is fixed', 'You get it in writing before you pay anything.' )
				. $fact( 'The web address is yours', 'I set it up, and it\'s in your name from day one.' )
				. $fact( 'Changes are part of the deal', 'Every plan has update time each month, so your site doesn\'t go stale.' )
				. $fact( 'You see it before it goes live', 'Every plan includes at least two rounds of changes.' )
			)
		)
	);
	$home .= byco_section(
		'review',
		"<!-- wp:quote -->\n<blockquote class=\"wp-block-quote\">" . trim( byco_p( '“Cole cooked. 100% worth it.”' ) ) . "<cite>sg0hann, video creator. <a href=\"/work/sg0hann/\">See their site</a></cite></blockquote>\n<!-- /wp:quote -->"
	);
	$home .= byco_section( 'section home-faq', byco_h( 'What people usually ask', 2, 'section__title' ) . byco_group( 'faqs', byco_faq( byco_faqs( array( 'need', 'monthly', 'domain', 'google', 'leave' ) ) ) ) );
	$home .= byco_section(
		'ask ask--short',
		byco_group(
			'ask__grid',
			byco_group( 'ask__text', byco_h( 'Have a project in mind?' ) . byco_p( 'Tell me what you do. I\'ll send a fixed price within 24 hours, and you don\'t pay anything until you say yes.' ) )
			. "<!-- wp:html -->\n<p class=\"actions\"><a class=\"btn btn--line\" href=\"#enquiry\">Get my price</a> <a href=\"/prices/\">See prices</a></p>\n<!-- /wp:html -->\n\n"
		),
		array( 'textColor' => 'white' )
	);

	$pages = array();

	$pages['home'] = array(
		'title'     => 'Home',
		'seo_title' => 'Byco | Website design in Porthcawl, South Wales',
		'seo_desc'  => 'Websites for small businesses in Porthcawl, Bridgend and South Wales. Designed, hosted and kept up to date by Cole. From £15 a month. Free quote in 24 hours.',
		'content'   => $home,
	);

	$redesign = byco_split(
		byco_h( 'Redesigns' ),
		byco_p( 'If your site is slow, hard to use on a phone, or you\'ve lost touch with whoever made it, I\'ll rebuild it properly on one of the plans.' )
		. byco_p( 'Moving your existing site over starts from £48. Your web address stays yours, and I\'ll keep whatever is still working.' )
		. byco_p( '<a href="/contact/?need=redesign">Get a quote for a redesign</a>' ),
		'redesign'
	);
	$care     = byco_split(
		byco_h( 'Hosting and care' ),
		byco_p( 'A site nobody looks after stops being useful. Every plan includes a monthly amount of care:' )
		. byco_ul( array( 'Hosting, so there\'s no separate bill', 'Fixes when something breaks', 'Between 1 and 4 hours of updates a month, depending on your plan' ) )
		. byco_p( 'Need more? <strong>Priority Care</strong> adds faster replies and double the update hours for £12 a month on top of any plan.' )
		. byco_p( '<a href="/contact/?need=care">Ask about Priority Care</a>' ),
		'care',
		true
	);
	$pages['websites'] = array(
		'title'     => 'Websites that do their job',
		'lead'      => 'People look you up, see what you do and what it costs, and get in touch. That\'s what I build for, whether you\'re starting fresh or replacing an old site.',
		'seo_title' => 'Small business website design and hosting | Byco',
		'seo_desc'  => 'Website design, build, hosting and updates for small businesses in South Wales. New sites, redesigns and monthly care from one person in Porthcawl.',
		'content'   => byco_split(
			byco_h( 'New websites' ),
			byco_p( 'For trades, salons, barbers, cafés, gyms, coaches, holiday lets, and anyone who gets most of their work from people nearby.' )
			. byco_ul( array( 'Your services, prices, photos and opening hours', 'Buttons to call, WhatsApp, book or ask for a quote', 'Fast on phones, and tidy on everything else', 'Page titles, descriptions and a sitemap so Google can read it', 'Your own web address, in your name' ) )
			. byco_p( 'No logo or text? I can make a simple logo (£75) and write your pages (£24 each).' )
			. byco_p( '<a href="/prices/">Compare the three plans</a>' )
		)
		. $redesign
		. $care
		. byco_split(
			byco_h( 'How it works' ),
			byco_p( 'Tell me about your business and I\'ll send a fixed price within 24 hours. Say yes, send me your photos and details, and I\'ll build it. You check everything before it goes live.' )
			. byco_p( 'One page is ready in about 3 days, up to five pages in about 10, and up to ten pages in about 18. The clock starts when I have everything from you.' )
		)
		. "<!-- wp:byco/projects {\"limit\":1} /-->\n\n"
		. byco_split( byco_h( 'Questions' ), byco_faq( byco_faqs( array( 'need', 'design', 'google', 'custom' ) ) ) )
		. byco_ask(),
	);
	$pages['prices'] = array(
		'title'     => 'Prices',
		'lead'      => 'A one-off cost to build your site, then a monthly price that covers hosting, fixes and updates.',
		'seo_title' => 'Website prices from £15 a month | Byco',
		'seo_desc'  => 'Three website plans for small businesses, from £15 a month plus £149 to build. Hosting, fixes and updates included. Extras and videos priced up front.',
		'content'   => "<!-- wp:byco/offer /-->\n\n" . byco_h( 'Website plans', 2, 'plans-title' ) . "<!-- wp:byco/plans /-->\n\n"
			. byco_p( 'Monthly plans run for at least 12 months, then month to month. Paying for the year up front works out as 2 months free. With the launch offer, the monthly price starts in month 4, or you get 15 months for the price of 12 if you pay yearly.' )
			. byco_split(
				byco_h( 'Something bigger?' ),
				byco_p( 'Custom sites with your own design or a lot of pages start at £1,200, paid in stages as the work is done.' ) . byco_p( '<a href="/contact/?need=custom">Discuss your project</a>' )
			)
			. byco_split(
				byco_h( 'Short videos' ),
				byco_table( array( 'Video', 'Price' ), array( array( 'One video, up to a minute', '£40' ), array( '4 videos a month', '£140 a month' ), array( 'A 60-second launch video with any website plan', '£30' ) ) ) . byco_p( '<a href="/videos/">See what the videos are for</a>' )
			)
			. byco_split(
				byco_h( 'Extras' ),
				byco_table(
					array( 'Extra', 'Price' ),
					array(
						array( 'Priority Care: faster replies, double the update hours', '£12 a month' ),
						array( 'Extra page', '£20' ),
						array( 'Text written for you', '£24 a page' ),
						array( 'Simple logo', '£75' ),
						array( 'Google Business profile set up', '£35' ),
						array( 'Moving your existing site over', 'From £48' ),
						array( 'Extra round of changes', '£16' ),
						array( 'Rush delivery', '30% on top of the build' ),
						array( 'Leaving? Take your site files with you', '£79 once' ),
					)
				)
			)
			. byco_split( byco_h( 'Questions about paying' ), byco_faq( byco_faqs( array( 'monthly', 'when', 'domain', 'leave' ) ) ) )
			. byco_ask(),
	);

	$pages['videos'] = array(
		'title'     => 'Short videos people actually finish',
		'lead'      => 'Vertical videos up to a minute long for TikTok, Reels and Shorts. I start with the most interesting bit, so people don\'t scroll straight past.',
		'seo_title' => 'Short-form video for small businesses | Byco',
		'seo_desc'  => 'Short videos for TikTok, Instagram Reels and YouTube Shorts, made for small businesses in South Wales. £40 each or 4 a month for £140.',
		'content'   => byco_group(
			'frames',
			byco_group( 'frame', byco_h( 'Your new website' ) . byco_p( 'A quick walkthrough to post the day it goes live, so people go and look. £30 with any website plan.' ) )
			. byco_group( 'frame', byco_h( 'Your business' ) . byco_p( 'Your shop, your work, your team, or a new service you want people to know about.' ) )
			. byco_group( 'frame', byco_h( 'Your event' ) . byco_p( 'A launch, open day, match or gig, cut down to the best moments.' ) ),
			array( 'align' => 'wide' )
		)
		. byco_split(
			byco_h( 'One, or four a month' ),
			byco_table( array( 'Option', 'Price' ), array( array( 'One video', '£40' ), array( '4 videos a month', '£140 a month' ), array( 'Launch video with a website plan', '£30' ) ) )
			. byco_p( 'Posting regularly is the hard part, so the monthly pack gives you one for every week.' )
			. "<!-- wp:html -->\n<p class=\"actions\"><a class=\"btn\" href=\"/contact/?need=video-pack\">Ask about 4 a month</a> <a class=\"btn btn--line\" href=\"/contact/?need=one-video\">Ask about one video</a></p>\n<!-- /wp:html -->\n\n"
		)
		. byco_split(
			byco_h( 'What you get' ),
			byco_p( 'The finished video, ready to post on your own accounts or use however you like. I don\'t run ads or manage your accounts.' )
			. byco_p( 'Making videos yourself and need covers? I also make <a href="/thumbnails/">thumbnails</a>.' )
		)
		. byco_ask(),
	);

	$pages['about'] = array(
		'title'     => 'I\'m Cole. I build every site myself.',
		'lead'      => 'Byco is short for Built by Cole. I\'m based in Porthcawl and I make websites and short videos for small businesses and creators.',
		'seo_title' => 'About Cole, web designer in Porthcawl | Byco',
		'seo_desc'  => 'Byco is Cole, a web designer in Porthcawl, South Wales. One person builds your site, answers your messages and looks after it once it\'s live.',
		'content'   => byco_split(
			byco_h( 'Who you\'ll deal with' ),
			byco_p( 'Me, start to finish. There\'s no account manager and no support queue. You get my number, and I get back to you within 24 hours.' )
			. byco_p( 'Before websites for other people, I was making my own content: gaming, music and streams. It teaches you quickly what people skip and what they tap. I bring that to every site, so yours is clear, quick to load and easy to act on.' )
		)
		. byco_split(
			byco_h( 'How I like to work' ),
			byco_ul( array( 'Plain English, no jargon', 'A fixed price before you pay', 'You see everything before it goes live', 'Your web address in your name', 'I stay on after launch to keep it right' ) ),
			'',
			true
		)
		. "<!-- wp:byco/projects /-->\n\n"
		. byco_split(
			byco_h( 'Find me online' ),
			byco_p( 'I\'m on <a href="https://www.instagram.com/builtbycolewales">Instagram</a>, <a href="https://www.tiktok.com/@builtbycolewales">TikTok</a> and <a href="https://www.youtube.com/@builtbycolewales">YouTube</a>.' )
		)
		. byco_ask(),
	);

	$pages['contact'] = array(
		'title'     => 'Get a price',
		'lead'      => 'Tell me about your business and I\'ll send you a fixed price within 24 hours. It\'s free, and you don\'t pay anything until you say yes.',
		'seo_title' => 'Get a free website quote | Byco, Porthcawl',
		'seo_desc'  => 'Get a fixed price for your website or video within 24 hours. Use the form, WhatsApp or call Cole on 07865 606629. Free, with no obligation.',
		'content'   => byco_group(
			'split page-contact',
			byco_group(
				'split__a',
				byco_h( 'Prefer to talk?' ) . "<!-- wp:byco/contact /-->\n\n"
				. byco_h( 'What happens next', 3 )
				. byco_p( 'I read it and reply within 24 hours, usually with a question or two about what you need.' )
				. byco_p( 'Then I send a fixed price and what it covers. If you\'re happy, we start. If it isn\'t for you, that\'s fine.' )
				. "<!-- wp:byco/offer /-->\n\n"
			)
			. "<!-- wp:byco/enquiry-form /-->\n\n",
			array( 'align' => 'wide' )
		)
		. byco_split( byco_h( 'Questions people ask' ), byco_faq( byco_faqs( array( 'fast', 'need', 'design', 'monthly', 'google', 'domain', 'redo' ) ) ) ),
	);

	$pages['thanks'] = array(
		'title'     => 'Thanks, got it',
		'lead'      => 'I\'ll reply within 24 hours. Check your spam folder too, just in case.',
		'seo_title' => 'Thanks | Byco',
		'seo_desc'  => 'Your message has been sent.',
		'content'   => byco_p( 'If you have a logo, some photos or a link to a site you like, dig them out now. It helps me give you a better answer.' )
			. byco_p( 'In a hurry? Message or call me.' ) . "<!-- wp:byco/contact /-->\n\n" . byco_p( 'While you wait, <a href="/work/">have a look at my work</a>.' ),
	);

	$pages['porthcawl'] = array(
		'title'     => 'Websites for Porthcawl businesses',
		'lead'      => 'I live and work in Porthcawl. I build your site, put it online and look after it, so if your prices or hours change you just message me.',
		'seo_title' => 'Website design in Porthcawl | Byco',
		'seo_desc'  => 'Website design for Porthcawl cafés, B&Bs, holiday lets, surf schools, barbers and trades. Built and looked after by Cole, based in the town.',
		'content'   => byco_split(
			byco_h( 'Who I build for' ),
			byco_p( 'Cafés, takeaways, B&amp;Bs, holiday lets, surf schools, barbers, trades and gyms. If customers need to find you, see your prices and get hold of you, a proper website does that better than a Facebook page.' )
			. byco_p( 'In summer the town fills up with people on their phones looking for somewhere to eat or stay. A page that loads fast, with a call button and a map, puts you in front of them.' )
		)
		. "<!-- wp:byco/projects {\"limit\":1} /-->\n\n"
		. byco_split(
			byco_h( 'What it costs' ),
			byco_p( 'Plans start at £15 a month after £149 to build it, and that covers hosting and updates. You get a fixed price before I start. Have a look at <a href="/prices/">the plans</a>, or read <a href="/website-cost/">what websites usually cost</a> if you\'re shopping around.' )
		)
		. byco_split(
			byco_h( 'Questions' ),
			byco_faq(
				array(
					'Do you only work in Porthcawl?' => 'No. I work with businesses across Bridgend and South Wales, and creators anywhere in the UK. Here\'s my page for <a href="/bridgend/">Bridgend</a>.',
					'Can you do a video as well?'    => 'Yes. I make short videos for TikTok, Reels and Shorts, like a walkthrough of your new site to post when it goes live. <a href="/videos/">See what I do</a>.',
				) + byco_faqs( array( 'fast', 'domain' ) )
			)
		)
		. byco_ask(),
	);

	$pages['bridgend'] = array(
		'title'     => 'Websites for Bridgend businesses',
		'lead'      => 'I make websites for small businesses all over Bridgend county, from the town out to Pencoed, Maesteg, Pyle and Kenfig Hill. I\'m just down the road in Porthcawl.',
		'seo_title' => 'Web design in Bridgend for small businesses | Byco',
		'seo_desc'  => 'Web design for trades, salons, cafés, gyms and coaches across Bridgend county. Fixed price up front, hosting and updates included.',
		'content'   => byco_split(
			byco_h( 'What you get' ),
			byco_p( 'A clean, quick site that works properly on phones. Your services, prices, photos and opening hours, with buttons so people can call, WhatsApp or send a booking request.' )
			. byco_p( 'It suits trades, salons, barbers, cafés, gyms, coaches and cleaners: anyone who gets most of their work from people nearby searching on Google. Bigger plans add more pages, a gallery or reviews page, and a blog.' )
		)
		. "<!-- wp:byco/projects {\"limit\":1} /-->\n\n"
		. byco_split(
			byco_h( 'What it costs' ),
			byco_p( 'Plans start at £15 a month after £149 to build it. That covers hosting and updates, and I tell you the price before I start. See <a href="/prices/">the plans</a>, or <a href="/website-cost/">what each option really costs</a> if you\'re thinking of doing it yourself.' )
		)
		. byco_split(
			byco_h( 'Questions' ),
			byco_faq(
				array( 'Which areas do you cover?' => 'All of Bridgend county: the town, Pencoed, Maesteg, Pyle, Kenfig Hill and <a href="/porthcawl/">Porthcawl</a>, plus anywhere else in South Wales.' )
				+ byco_faqs( array( 'redo', 'need', 'monthly' ) )
			)
		)
		. byco_ask(),
	);

	$pages['website-cost'] = array(
		'title'     => 'How much does a small business website cost?',
		'lead'      => 'Anything from about £10 a month to a few thousand pounds. Here\'s what you get for your money, and the things people forget to ask about.',
		'seo_title' => 'How much does a small business website cost? | Byco',
		'seo_desc'  => 'What a small business website costs in the UK: doing it yourself, a freelancer, an agency or a monthly plan. Plus the costs people forget.',
		'content'   => byco_group(
				'cost-table',
				byco_table(
				array( 'Option', 'Up front', 'Ongoing', 'Good for' ),
				array(
					array( 'Do it yourself (Wix, Squarespace and similar)', '£0', 'Roughly £10 to £30 a month, plus your time', 'People with time and an eye for design' ),
					array( 'Freelancer', 'Often a few hundred to £1,500', 'Hosting and changes are often extra', 'A one-off build you\'ll look after yourself' ),
					array( 'Agency', 'Usually £2,000 and up', 'Monthly retainers are common', 'Bigger businesses with bigger budgets' ),
					array( 'Byco', 'From £149', 'From £15 a month, hosting and updates included', 'Local businesses that want it done and looked after' ),
				)
			)
	. byco_p( 'These are rough figures. Prices vary a lot from person to person and depend on what you need.' ),
				array( 'align' => 'wide' )
			)
			. byco_split( byco_h( 'The costs people forget' ), byco_ul( array( '<strong>Your web address.</strong> Usually about £8 to £16 a year.', '<strong>Hosting</strong>, which keeps your site online. Some quotes quietly leave it out.', '<strong>Changes once it\'s live.</strong> New prices, new photos, different hours. Some people charge every time.', '<strong>The words and photos.</strong> If you don\'t have them, someone has to write or take them.', '<strong>Fixing things</strong> when something breaks, which it will at some point.' ) ) )
			. byco_split( byco_h( 'What changes the price' ), byco_ul( array( 'How many pages you need', 'Booking or enquiry forms', 'An online shop or taking payments on the site', 'Whether you supply the text, logo and photos or need them made', 'How quickly you need it' ) ) )
			. byco_split( byco_h( 'Questions to ask before you pay anyone' ), byco_ul( array( 'Will the web address be in my name?', 'Is hosting included, and for how long?', 'How do I get changes made, and what do they cost?', 'What happens if I stop paying? Can I take the site with me?', 'Will it work properly on phones?' ) ) )
			. byco_split( byco_h( 'Where I fit in' ), byco_p( 'I\'m Cole, and Byco is just me. I make sites for small businesses in <a href="/porthcawl/">Porthcawl</a>, <a href="/bridgend/">Bridgend</a> and around South Wales. You pay once to have it built, then a monthly price that covers hosting and changes. It\'s all on the <a href="/prices/">prices page</a>, and if you\'re not sure what you need, just ask.' ) )
			. byco_ask(),
	);

	$pages['thumbnails'] = array(
		'title'     => 'Thumbnails and covers',
		'lead'      => 'For YouTube, Shorts, TikTok and Instagram. Big faces, few words, high contrast, and checked at the size people see them.',
		'seo_title' => 'YouTube thumbnails and TikTok covers | Byco',
		'seo_desc'  => 'Custom thumbnails and covers for YouTube, Shorts, TikTok and Instagram, made by a creator. Single covers from £6, packs of 3 or 10.',
		'content'   => byco_split(
			byco_h( 'Prices' ),
			byco_table(
				array( 'What you get', 'Price' ),
				array(
					array( 'Cover for a Short, TikTok or Reel. 1 revision, ready in 24 hours.', '£6' ),
					array( 'One thumbnail. 2 revisions, ready in 48 hours.', '£12' ),
					array( '3 thumbnails in a matching style, ready in 4 days', '£31' ),
					array( '10 thumbnails, ordered as you need them', '£92' ),
				)
			)
			. byco_p( 'Extra platform size, layered file or extra revision: £4 each. A second version to test: £8. Within 24 hours: 50% on top.' )
			. "<!-- wp:html -->\n<p class=\"actions\"><a class=\"btn\" href=\"/contact/?need=thumbnails\">Ask about thumbnails</a></p>\n<!-- /wp:html -->\n\n"
		)
		. byco_split(
			byco_h( 'How it works' ),
			byco_p( 'Send the video title or topic, any photos or screenshots, and a link to thumbnails you like. I\'ll reply with a price and an invoice, and start once it\'s paid.' )
			. byco_p( 'You get files sized for every platform you picked: 1280 × 720 for YouTube, 1080 × 1920 for Shorts and TikTok, 1080 × 1350 for Instagram.' )
		)
		. byco_split(
			byco_h( 'Questions' ),
			byco_faq(
				array(
					'Can you match my channel\'s style?' => 'Yes. Send a few past thumbnails and I\'ll keep the fonts, colours and feel consistent.',
					'Who owns the thumbnail?'            => 'You do, once it\'s paid for. I may show it in my portfolio unless you ask me not to.',
				)
			)
		),
	);

	$pages['privacy'] = array(
		'title'     => 'Privacy policy',
		'lead'      => 'Last updated 24 December 2026',
		'template'  => 'page-plain',
		'seo_title' => 'Privacy policy | Byco',
		'seo_desc'  => 'How Byco handles your information when you use this site or send an enquiry.',
		'content'   => byco_p( 'This site is run by Cole, trading as Byco (Built by Cole), a sole trader based in the UK. This page explains what information is collected when you use byco.dev and what happens to it. Questions? Email <a href="mailto:hello@byco.dev">hello@byco.dev</a>.' )
			. byco_h( 'What I collect' )
			. byco_p( '<strong>What you send me.</strong> When you use the enquiry form, I get what you type in: your name, your email or phone number, and what you tell me about your business.' )
			. byco_p( '<strong>Messages.</strong> If you email or WhatsApp me, I keep the conversation so I can do the work and answer questions.' )
			. byco_h( 'Where it goes' )
			. byco_p( 'The form emails your message to me and keeps a copy in this site\'s private dashboard, which only I can open. To stop spam, the site also remembers a scrambled version of your IP address for up to an hour after you send a message.' )
			. byco_p( '<strong>Hosting.</strong> The company hosting the site keeps standard server logs, such as IP addresses, for security. It also counts visits and page views, and may use its own cookie to do that.' )
			. byco_h( 'Cookies' )
			. byco_p( 'I don\'t add any advertising cookies. The only cookies come from the hosting, as described above.' )
			. byco_h( 'Why I use your information' )
			. byco_p( 'To reply to you, quote for work, do the work you\'ve paid for, and send invoices. I never sell your information or use it for marketing you didn\'t ask for.' )
			. byco_h( 'How long I keep it' )
			. byco_p( 'Enquiries are deleted from this site within 12 months. Records for paid work are kept for as long as UK tax rules require.' )
			. byco_h( 'Your rights' )
			. byco_p( 'Under UK data protection law you can ask to see, correct or delete the information I hold about you, or object to how it\'s used. Email me and I\'ll sort it within a month. If you\'re not happy with the answer, you can complain to the Information Commissioner\'s Office at <a href="https://ico.org.uk">ico.org.uk</a>.' ),
	);

	$pages['terms'] = array(
		'title'     => 'Terms',
		'lead'      => 'Last updated 22 November 2026',
		'template'  => 'page-plain',
		'seo_title' => 'Terms | Byco',
		'seo_desc'  => 'Terms for website builds, upkeep, videos and thumbnail work from Byco.',
		'content'   => byco_p( 'These terms cover website builds, upkeep and thumbnails from Cole, trading as Built by Cole (UK). By paying an invoice or a deposit you agree to them. If something here clashes with a written quote I\'ve sent you, the quote wins.' )
			. byco_h( 'Quotes and payment' )
			. byco_ul(
				array(
					'You always get a quote before any work starts.',
					'Monthly website plans have a setup fee and a 12-month minimum, then run month to month. Cancelling early means paying the remaining months.',
					'Launch offer: while it\'s running, your first 3 months of upkeep are free. You still pay the setup fee as normal. On monthly plans, the 12-month minimum starts when your site goes live, so the free months count towards it. On yearly plans, you get 15 months for the price of 12.',
					'Pay-once plans: Starter is paid in full up front. Business, Pro and shop plans are 50% to start and 50% before launch. Custom is paid in milestones.',
					'Thumbnails are paid in full before work starts.',
				)
			)
			. byco_h( 'Timings' )
			. byco_p( 'Delivery times start once I have everything I need from you, such as your text, photos, logo or video details. Late material means a later delivery.' )
			. byco_h( 'Revisions' )
			. byco_p( 'Each plan or pack includes a set number of revisions to the design we agreed. New pages, new features or a brand-new concept count as extra work and are quoted separately.' )
			. byco_h( 'Your content' )
			. byco_p( 'You confirm you have the right to use anything you send me, like photos, logos, music and footage. I\'m not responsible for content you supply.' )
			. byco_h( 'Who owns what' )
			. byco_ul(
				array(
					'<strong>Thumbnails:</strong> yours once paid for. I may show them in my portfolio unless you ask me not to.',
					'<strong>Websites:</strong> your domain is always in your name. While you\'re on upkeep, I host and maintain the site files. To take the files yourself, there\'s a one-time handover fee shown on the <a href="/prices/">prices page</a>.',
					'<strong>Ready-made HTML designs:</strong> you can use one on one site of your own. You can\'t resell the design itself.',
				)
			)
			. byco_h( 'Upkeep' )
			. byco_p( 'Upkeep covers small updates, fixes and keeping your site online, within the monthly hours in your plan. Unused hours don\'t roll over.' )
			. byco_h( 'Refunds' )
			. byco_p( 'If you cancel before I start, you get a full refund. Once work has started, deposits cover time already spent and aren\'t refundable. Your legal rights as a consumer aren\'t affected.' )
			. byco_h( 'Liability' )
			. byco_p( 'I take care with every project but can\'t promise a site will never go down or that a thumbnail will hit a certain number of views. My liability is limited to the amount you paid for the work in question.' )
			. byco_h( 'Contact' )
			. byco_p( 'Email <a href="mailto:hello@byco.dev">hello@byco.dev</a> or WhatsApp +44 7865 606629.' ),
	);

	return $pages;
}

/** Answers used on more than one page. */
function byco_faqs( array $keys ): array {
	$all = array(
		'fast'    => array( 'How fast can my site be live?', 'A one-page Starter site is usually ready in about 3 days, and a Business site in about 10, once I have your logo, photos and details.' ),
		'need'    => array( 'What do I need to give you?', 'Your logo if you have one, a few photos, your services and prices, and your opening hours. No logo or text? I can make those for you as an extra.' ),
		'design'  => array( 'What if I don\'t like the design?', 'Tell me and I\'ll change it. Starter and Business include 2 rounds of changes to the design we agree on, and Pro includes 3. You check everything before it goes live.' ),
		'monthly' => array( 'How does paying monthly work?', 'You pay once to have the site built, then the monthly price. There\'s a 12-month minimum, and after that it\'s month to month. Paying for the year up front works out cheaper.' ),
		'google'  => array( 'Will people find me on Google?', 'Every site gets proper page titles, descriptions and a sitemap so Google can read it. Business and Pro include local SEO, and Pro includes help with your Google Business profile. Nobody can promise you the top spot.' ),
		'domain'  => array( 'Who owns the web address?', 'You do. It costs about £8 to £16 a year, stays in your name, and I set it all up for you.' ),
		'redo'    => array( 'I already have a website. Can you redo it?', 'Yes. I can rebuild it properly, and moving your existing site over starts from £48.' ),
		'custom'  => array( 'What if I need more than ten pages?', 'Custom sites with your own design or a lot of pages start at £1,200. Tell me what you have in mind and I\'ll give you a fixed price.' ),
		'when'    => array( 'When do I pay?', 'Nothing until you\'ve said yes to a fixed price. Then the build cost, and the monthly price once your site is live.' ),
		'leave'   => array( 'What if I want to leave?', 'After the 12-month minimum you can stop whenever you like. Your web address is already yours, and you can take the site files for a one-off £79.' ),
	);
	$out = array();
	foreach ( $keys as $key ) {
		$out[ $all[ $key ][0] ] = $all[ $key ][1];
	}
	return $out;
}
