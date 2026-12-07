import { render } from 'preact';
import '@fontsource/nunito-sans/latin-400.css';
import '@fontsource/nunito-sans/latin-700.css';
import '@fontsource/nunito-sans/latin-800.css';
import './stil.css';
import { App } from './ui/app';

render(<App />, document.getElementById('app')!);
