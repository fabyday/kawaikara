const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadSourceModule } = require('../Helpers/SourceModule.cjs');
const { NetflixProvider } = loadSourceModule(
    'packages/builtin-sites/src/Providers/Netflix/Provider.ts',
);
const provider = NetflixProvider.prototype;

test('Netflix assigns menu priority only to playback routes, preserving login and browsing', () => {
    for (const url of [
        'https://www.netflix.com/watch/123',
        'https://netflix.com/watch/123?track=1',
    ]) {
        assert.equal(provider.getTabNavigationPolicy(url), 'menu');
        assert.equal(
            provider.getSpaceKeyAction(url),
            'netflix.toggle-playback',
        );
        assert.equal(provider.allowPictureInPicture(url), true);
    }
    for (const url of [
        'https://www.netflix.com/login',
        'https://www.netflix.com/browse',
        'https://www.netflix.com/watch/',
        'https://netflix.com.example/watch/123',
        'broken',
    ]) {
        assert.equal(provider.getTabNavigationPolicy(url), 'controls');
        assert.equal(provider.getSpaceKeyAction(url), undefined);
        assert.equal(provider.allowPictureInPicture(url), false);
    }
});
