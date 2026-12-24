// Small helpers. The site works without this file.
( () => {
	// Hide the phone contact bar while the form or footer is on screen.
	const bar = document.querySelector( '[data-contact-bar]' );
	if ( bar && 'IntersectionObserver' in window ) {
		const seen = new Set();
		const watch = new IntersectionObserver( ( entries ) => {
			entries.forEach( ( e ) => ( e.isIntersecting ? seen.add( e.target ) : seen.delete( e.target ) ) );
			bar.classList.toggle( 'is-hidden', seen.size > 0 );
		} );
		document.querySelectorAll( '.enquiry, .site-footer, .hero' ).forEach( ( el ) => watch.observe( el ) );
	}

	// Pointer play. Skipped for touch and for people who ask for less movement.
	if ( matchMedia( '(hover: hover) and (prefers-reduced-motion: no-preference)' ).matches ) {
		const word = document.querySelector( '.cut-heading' );
		word?.addEventListener( 'pointermove', ( e ) => {
			const r = word.getBoundingClientRect();
			word.style.setProperty( '--pull', ( ( e.clientX - r.left ) / r.width - 0.5 ).toFixed( 3 ) );
		} );
		word?.addEventListener( 'pointerleave', () => word.style.setProperty( '--pull', 0 ) );
		// Dark mode above the cut, light mode below: the cut follows the pointer.
		document.querySelectorAll( '.shot--two' ).forEach( ( shot ) => {
			const stage = shot.closest( '.stage' );
			shot.addEventListener( 'transitionend', ( e ) => e.propertyName === '--at' && stage.matches( ':hover' ) && shot.classList.add( 'is-live' ) );
			stage.addEventListener( 'pointermove', ( e ) => {
				const r = shot.getBoundingClientRect();
				const slope = ( ( e.clientX - r.left ) / r.width - 0.5 ) * 23;
				const at = ( ( e.clientY - r.top ) / r.height ) * 100 + slope;
				shot.style.setProperty( '--pointer', Math.max( -12, Math.min( 112, at ) ).toFixed( 1 ) + '%' );
			} );
			stage.addEventListener( 'pointerleave', () => shot.classList.remove( 'is-live' ) );
		} );
	}

	// The phone menu.
	const menu = document.querySelector( '.site-nav .wp-block-navigation__responsive-container' );
	if ( menu ) {
		const open = document.querySelector( '.wp-block-navigation__responsive-container-open' );
		const close = menu.querySelector( '.wp-block-navigation__responsive-container-close' );
		const dialog = menu.querySelector( '.wp-block-navigation__responsive-dialog' );
		const show = ( on ) => {
			menu.classList.toggle( 'has-modal-open', on );
			menu.classList.toggle( 'is-menu-open', on );
			document.documentElement.classList.toggle( 'has-modal-open', on );
			Object.entries( { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Menu' } ).forEach( ( [ k, v ] ) => ( on ? dialog.setAttribute( k, v ) : dialog.removeAttribute( k ) ) );
			if ( on ) menu.querySelector( 'li a' ).focus();
		};
		const shut = () => {
			show( false );
			open.focus();
		};
		open.addEventListener( 'click', () => show( true ) );
		close.addEventListener( 'click', shut );
		menu.addEventListener( 'keydown', ( e ) => {
			if ( ! menu.classList.contains( 'is-menu-open' ) ) return;
			if ( e.key === 'Escape' ) shut();
			if ( e.key !== 'Tab' ) return;
			// Keep the keyboard inside the menu while it is open.
			const stops = [ ...menu.querySelectorAll( 'button, a' ) ];
			const end = e.shiftKey ? stops[ 0 ] : stops.at( -1 );
			if ( document.activeElement === end ) {
				e.preventDefault();
				( e.shiftKey ? stops.at( -1 ) : stops[ 0 ] ).focus();
			}
		} );
		// Coming back with the back button should not show an open menu.
		window.addEventListener( 'pageshow', ( e ) => e.persisted && show( false ) );
	}
} )();
