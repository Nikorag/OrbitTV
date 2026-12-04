import { APP_VERSION } from '../version';

const pkg = require('../../../package.json');
const app = require('../../../app.json');

describe('app version', () => {
  it('matches package.json and app.json (the release workflow stamps all of them from the tag)', () => {
    expect(APP_VERSION).toBe(pkg.version);
    expect(APP_VERSION).toBe(app.expo.version);
  });
});
