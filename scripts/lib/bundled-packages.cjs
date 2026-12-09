// Packaging metadata only: never imports executable Provider or Plugin entry points.
const fs = require('node:fs');
const path = require('node:path');
const {createRequire} = require('node:module');
function bundledPackages(root) {
    const requireFromApp=createRequire(path.join(root,'package.json'));
    const names=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).kawaikara?.bundles??[];
    return names.map(name=>{
        const filename=requireFromApp.resolve(name+'/package.json');
        return {directory:path.dirname(filename),metadata:JSON.parse(fs.readFileSync(filename,'utf8'))};
    });
}
function relativePath(root,value) {
    if(typeof value!=='string'||!value||path.isAbsolute(value)||value.includes('\\')||value.split('/').includes('..'))throw new Error('Invalid Bundle packaging path.');
    return path.resolve(root,value);
}
function bundledResources(root) {
    return bundledPackages(root).flatMap(({directory,metadata})=>(metadata.kawaikara?.resources??[]).flatMap(resource=>{
        if(!metadata.dependencies?.[resource.dependency])throw new Error('Undeclared Bundle packaging dependency.');
        const ownerRequire=createRequire(path.join(directory,'package.json'));
        const dependency=path.dirname(ownerRequire.resolve(resource.dependency+'/package.json'));
        const from=relativePath(dependency,resource.directory);
        relativePath(root,resource.to);
        return fs.existsSync(from)?[{from,to:resource.to,filter:resource.filter}]:[];
    }));
}
module.exports={bundledPackages,bundledResources};
