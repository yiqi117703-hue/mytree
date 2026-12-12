// The fragment never goes into the request URL. Only ciphertext lives on Pages.
// File layout: 12-byte IV, AES-GCM ciphertext and 16-byte authentication tag.
// Plaintext repeats [4-byte big endian length, JPEG bytes] for each picture.
export async function unlockAlbum(fragment) {
    const match = /^#album=([A-Za-z0-9_-]{43})$/.exec(fragment);
    if (!match || !crypto.subtle) throw new Error('Invalid link or unavailable Web Crypto');
    const raw = Uint8Array.from(atob(match[1].replace(/-/g,'+').replace(/_/g,'/')+'='), c => c.charCodeAt(0));
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
    const id = Array.from(digest.slice(0,16), b => b.toString(16).padStart(2,'0')).join('');
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    const response = await fetch('./albums/'+id+'.bin', {referrerPolicy:'no-referrer',credentials:'omit'});
    if (!response.ok) throw new Error('Album unavailable');
    const data = await response.arrayBuffer();
    const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12)}, key, data.slice(12));
    const view = new DataView(plain);
    const photos = [];
    for (let i = 0; i < plain.byteLength;) {
        const length = view.getUint32(i);
        i += 4;
        if (length < 4 || i + length > plain.byteLength || photos.length >= 120) throw new Error('Invalid album');
        photos.push(new Blob([new Uint8Array(plain,i,length)],{type:'image/jpeg'}));
        i += length;
    }
    if (!photos.length) throw new Error('Empty album');
    return photos;
}
