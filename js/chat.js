// The chat box. Replies load the first time it opens. Nothing typed here leaves the browser.
( () => {
	const cfg = { replies: '/chat/replies.json', css: '/css/chat.css', whatsapp: 'https://wa.me/447865606629', contact: '/contact/' };

	/* Matching */
	const DROP = new Set( 'a an the is are am be do does did can could would will i im ive id me my we our you your u it its this that to of for on in at with and or if so have has had get got just please really about there them they some any what whats how when tell mate bro man pls please'.split( ' ' ) );
	const HELLO = new Set( 'hi hey hello hiya yo mate morning afternoon evening alright helo shwmae'.split( ' ' ) );
	const stem = ( w ) => ( w.length > 4 ? w.replace( /(ings?|ers?|ed|es|s)$/, '' ) : w.length > 3 ? w.replace( /s$/, '' ) : w );
	const SIDE = [ 'video', 'thumbnail', 'redesign' ];
	const split = ( t ) => t.toLowerCase().normalize( 'NFD' ).replace( /[\u0300-\u036f'’]/g, '' ).split( /[^a-z0-9£@/]+/ ).filter( Boolean );
	const near = ( a, b ) => {
		if ( a === b ) return 1;
		const swapped = a.length === b.length && [ ...a ].sort().join() === [ ...b ].sort().join();
		if ( swapped && a.length > 3 && a[ 0 ] === b[ 0 ] ) return 0.7;
		if ( a.length < 5 || b.length < 5 ) return 0;
		if ( ( b.startsWith( a ) || a.startsWith( b ) ) ) return 0.8;
		if ( Math.abs( a.length - b.length ) > 1 || a[ 0 ] !== b[ 0 ] ) return 0;
		// One slip: a wrong, missing or extra letter.
		let i = 0;
		while ( i < a.length && a[ i ] === b[ i ] ) i++;
		const rest = ( x, y ) => a.slice( i + x ) === b.slice( i + y );
		return rest( 1, 1 ) || rest( 1, 0 ) || rest( 0, 1 ) ? 0.7 : 0;
	};
	const prepare = ( replies ) => {
		const seen = {};
		const docs = replies.map( ( r ) => {
			const question = split( r.q ).map( stem );
			const words = [ ...question, ...split( r.w ).map( stem ) ];
			new Set( words ).forEach( ( w ) => ( seen[ w ] = ( seen[ w ] || 0 ) + 1 ) );
			return { r, question: new Set( question ), words: [ ...new Set( words ) ], text: ` ${ words.join( ' ' ) } ` };
		} );
		// Rare words say more about the question than common ones. Unknown words count a little against a match.
		const weight = ( w ) => ( seen[ w ] ? Math.log( 1 + docs.length / seen[ w ] ) ** 2 : 9 );
		return ( text ) => {
			const raw = split( text );
			const real = raw.filter( ( w ) => ! HELLO.has( w ) );
			const all = ( real.length ? real : raw ).map( stem );
			const useful = ( real.length ? real : raw ).filter( ( w ) => ! DROP.has( w ) ).map( stem );
			const asked = [ ...new Set( useful.length ? useful : all ) ];
			const total = asked.reduce( ( n, w ) => n + weight( w ), 0 ) || 1;
			return docs
				.map( ( d ) => {
					let got = 0;
					asked.forEach( ( w ) => {
						let best = 0;
						d.words.forEach( ( x ) => ( best = Math.max( best, near( w, x ) * ( d.question.has( x ) ? 1.15 : 1 ) ) ) );
						got += best * weight( w );
					} );
					let runs = 0;
					for ( let i = 0; i < all.length - 1; i++ ) if ( ( asked.includes( all[ i ] ) || asked.includes( all[ i + 1 ] ) ) && d.text.includes( ` ${ all[ i ] } ${ all[ i + 1 ] } ` ) ) runs++;
					// Without saying video or thumbnail, people mean a website.
					const side = SIDE.some( ( w ) => d.question.has( w ) && ! asked.includes( w ) ) ? 0.3 : 0;
					const same = d.r.q.toLowerCase().replace( /\W/g, '' ) === text.toLowerCase().replace( /\W/g, '' );
					return { r: d.r, score: got / total + ( 0.35 * runs ) / Math.max( all.length - 1, 1 ) - side - d.words.length * 0.002 + ( same ? 5 : 0 ) };
				} )
				.sort( ( a, b ) => b.score - a.score );
		};
	};
	window.bycoChatPrepare = prepare;

	/* Box */
	const el = ( tag, attrs = {}, ...kids ) => {
		const node = document.createElement( tag );
		Object.entries( attrs ).forEach( ( [ k, v ] ) => ( k === 'onclick' ? node.addEventListener( 'click', v ) : node.setAttribute( k, v ) ) );
		node.append( ...kids );
		return node;
	};
	const START = [ 'How much is a website?', 'Which plan should I pick?', 'How long does a website take?', 'Can I see your work?', 'Do you make videos?' ];
	const calm = matchMedia( '(prefers-reduced-motion: reduce)' );
	let box, log, input, find, opener, chips;

	const css = el( 'link', { rel: 'stylesheet', href: cfg.css } );
	document.head.append( css );

	const down = ( node ) => {
		// Keep the visitor's question at the top, so a long reply reads from its start.
		log.scrollTo( { top: node.offsetTop - 12, behavior: calm.matches ? 'auto' : 'smooth' } );
	};
	const suggest = ( list ) => {
		chips?.remove();
		chips = el( 'div', { class: 'chat__chips', role: 'group', 'aria-label': 'Suggested questions' } );
		list.forEach( ( q ) => chips.append( el( 'button', { type: 'button', onclick: () => ask( q ) }, q ) ) );
		log.append( chips );
	};
	const reply = ( text, links = [] ) => {
		const bubble = el( 'div', { class: 'chat__cole' }, el( 'p', {}, text ) );
		if ( links.length ) {
			const row = el( 'p', { class: 'chat__links' } );
			links.forEach( ( [ label, url ] ) => row.append( el( 'a', { href: url }, label ) ) );
			bubble.append( row );
		}
		log.append( bubble );
		return bubble;
	};
	const load = async () => {
		if ( find ) return;
		const res = await fetch( cfg.replies );
		if ( ! res.ok ) throw new Error( res.status );
		find = prepare( await res.json() );
	};
	const ask = async ( text ) => {
		text = text.trim().slice( 0, 300 );
		if ( ! text ) return;
		chips?.remove();
		const mine = el( 'div', { class: 'chat__you' }, el( 'p', {}, text ) );
		log.append( mine );
		input.value = '';
		const whatsapp = [ 'Ask Cole on WhatsApp', `${ cfg.whatsapp }?text=${ encodeURIComponent( text ) }` ];
		try {
			await load();
		} catch {
			reply( 'I can\'t load my replies right now. Send it to me on WhatsApp and I\'ll answer you myself.', [ whatsapp, [ 'Use the form', cfg.contact ] ] );
			down( mine );
			return;
		}
		const [ first, ...others ] = find( text );
		const more = others.filter( ( o ) => o.score > 0.45 ).slice( 0, 3 ).map( ( o ) => o.r.q );
		if ( first.score >= 0.6 ) {
			reply( first.r.a, first.r.l );
			if ( more.length ) suggest( more );
		} else {
			reply( 'I haven\'t got a reply ready for that one. Send it to me on WhatsApp and I\'ll answer it myself.', [ whatsapp, [ 'Use the form', cfg.contact ] ] );
			const close = [ first, ...others ].filter( ( o ) => o.score > 0.3 ).slice( 0, 3 ).map( ( o ) => o.r.q );
			suggest( close.length ? close : START.slice( 0, 3 ) );
		}
		down( mine );
	};
	const build = () => {
		log = el( 'div', { class: 'chat__log', role: 'log', 'aria-label': 'Conversation', tabindex: '0' } );
		input = el( 'input', { id: 'byco-chat-input', type: 'text', maxlength: '300', autocomplete: 'off', enterkeyhint: 'send', placeholder: 'Ask me anything' } );
		const form = el( 'form', { class: 'chat__form' }, el( 'label', { for: 'byco-chat-input', class: 'screen-reader-text' }, 'Your question' ), input, el( 'button', { type: 'submit' }, 'Ask' ) );
		form.addEventListener( 'submit', ( e ) => {
			e.preventDefault();
			ask( input.value );
		} );
		box = el(
			'div',
			{ class: 'chat', role: 'dialog', 'aria-labelledby': 'byco-chat-title', hidden: '' },
			el(
				'div',
				{ class: 'chat__top' },
				el( 'div', {}, el( 'h2', { id: 'byco-chat-title' }, 'Ask Byco' ), el( 'p', {}, 'Automatic replies' ) ),
				el( 'button', { type: 'button', class: 'chat__close', 'aria-label': 'Close chat', onclick: () => toggle( false ) } )
			),
			log,
			form
		);
		box.addEventListener( 'keydown', ( e ) => e.key === 'Escape' && toggle( false ) );
		document.body.append( box );
		reply( 'Hi, what do you want to know? Type a question or tap one of these.' );
		suggest( START );
	};
	const toggle = ( open, from ) => {
		if ( ! box ) build();
		if ( from ) opener = from;
		box.hidden = ! open;
		document.documentElement.classList.toggle( 'chat-open', open );
		launchers.forEach( ( b ) => b.setAttribute( 'aria-expanded', open ) );
		if ( open ) {
			load().catch( () => {} );
			input.focus( { preventScroll: true } );
		} else {
			opener?.focus();
		}
	};
	const launcher = ( cls, label ) => {
		const b = el( 'button', { type: 'button', class: cls, 'aria-expanded': 'false', 'aria-haspopup': 'dialog' }, label );
		b.addEventListener( 'click', () => toggle( ! box || box.hidden, b ) );
		return b;
	};
	const launchers = [ launcher( 'chat-launch', 'Ask a question' ) ];
	const start = () => {
		document.body.append( launchers[ 0 ] );
		// Stay out of the way while someone is filling in the form.
		const enquiry = document.querySelector( '.enquiry' );
		if ( enquiry && window.IntersectionObserver ) {
			new IntersectionObserver( ( seen ) => launchers[ 0 ].classList.toggle( 'is-away', seen.at( -1 ).isIntersecting ) ).observe( enquiry );
		}
		const bar = document.querySelector( '[data-contact-bar]' );
		if ( bar ) {
			launchers.push( launcher( 'contact-bar__ask', 'Ask' ) );
			bar.prepend( launchers[ 1 ] );
			document.body.classList.add( 'has-contact-bar' );
		}
	};
	// Wait for the styles, so the button never flashes unstyled.
	if ( css.sheet ) start();
	else css.addEventListener( 'load', start );
} )();
