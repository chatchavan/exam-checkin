'use strict';
// The camera and the offline copy need https. chatw.ch also answers http.
if (location.protocol === 'http:' && !/^(localhost|127\.|192\.168\.|10\.|172\.)|\.local$/.test(location.hostname)) {
  location.replace('https:' + location.href.slice(5));
}
