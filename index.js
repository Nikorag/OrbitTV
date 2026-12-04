import { registerRootComponent } from 'expo';
import './src/lib/webRemote';
import { installProxy } from './src/lib/proxy';
installProxy();
import App from './src/App';

registerRootComponent(App);
