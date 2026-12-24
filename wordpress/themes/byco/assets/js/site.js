// Small helpers. The site works without this file.
( () => {
	// After a form error, move to the message so nobody has to hunt for it.
	window.addEventListener( 'load', () => setTimeout( () => document.querySelector( '[data-focus]' )?.focus() ) );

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

	// Stop double sends.
	document.querySelectorAll( '.enquiry' ).forEach( ( form ) => {
		form.addEventListener( 'submit', () => {
			const button = form.querySelector( '[type=submit]' );
			setTimeout( () => {
				button.disabled = true;
				button.textContent = 'Sending';
			} );
		} );
	} );
	window.addEventListener( 'pageshow', ( e ) => {
		if ( e.persisted ) document.querySelectorAll( '.enquiry [type=submit]' ).forEach( ( b ) => {
			b.disabled = false;
			b.textContent = 'Send and get my price';
		} );
	} );
} )();
