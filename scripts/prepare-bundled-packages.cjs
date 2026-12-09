const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {bundledPackages} = require('./lib/bundled-packages.cjs');
const cli = process.env.npm_execpath;
if(!cli)throw new Error('Run Bundle preparation through the package manager.');
for(const {directory,metadata} of bundledPackages(path.resolve(__dirname,'..'))) {
    if(!metadata.scripts?.['prepare:bundle'])continue;
    const result=spawnSync(process.execPath,[cli,'--dir',directory,'run','prepare:bundle'],{stdio:'inherit'});
    if(result.error)throw result.error;
    if(result.status!==0)process.exit(result.status??1);
}
