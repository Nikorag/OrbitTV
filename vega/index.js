import { AppRegistry, LogBox } from 'react-native';
import './src/lib/webRemote';
import { installProxy } from './src/lib/proxy';
import { App } from './src/App';
import { name as appName } from './app.json';

installProxy();

// Temporary workaround for problem with nested text not working currently.
LogBox.ignoreAllLogs();

AppRegistry.registerComponent(appName, () => App);
