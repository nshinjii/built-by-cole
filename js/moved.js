// Sends old addresses such as /contact.html?need=Business to the new page, keeping what comes after the "?".
location.replace( new URL( document.querySelector( 'link[rel=canonical]' ).href ).pathname + location.search + location.hash );
