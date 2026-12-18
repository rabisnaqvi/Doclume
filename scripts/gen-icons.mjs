#!/usr/bin/env node
import { copyFileSync } from 'node:fs';

const icons = new URL('../assets/brand/icons/', import.meta.url);
const packages = new URL('../packages/', import.meta.url);

copyFileSync(new URL('extension-128.png', icons), new URL('vscode/images/icon.png', packages));
copyFileSync(new URL('favicon-adaptive.svg', icons), new URL('web/public/favicon.svg', packages));
