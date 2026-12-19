import c from './build.mjs';import {writeFileSync} from 'node:fs';writeFileSync('artifacts.json',JSON.stringify(c,null,2))
