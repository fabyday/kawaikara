const fs = require('node:fs');
const path = require('node:path');
const {isBuiltin} = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const sourceRoot = path.join(root, 'src');
const pkg = require('../package.json');
const dependencies = {...pkg.dependencies,...pkg.devDependencies};
const aliases = new Set(pkg.kawaikara?.buildAliases ?? []);
const errors=[]; let files=0, imports=0;
const inside=(base,file)=>{const relative=path.relative(base,file);return !path.isAbsolute(relative)&&relative!=='..'&&!relative.startsWith('..'+path.sep);};
function manifestFor(file) {
    for(let directory=path.dirname(file);inside(sourceRoot,directory);directory=path.dirname(directory)) {
        const filename=path.join(directory,'manifest.json');
        if(fs.existsSync(filename)) return JSON.parse(fs.readFileSync(filename,'utf8'));
    }
    return {};
}
function visit(directory){
    for(const item of fs.readdirSync(directory,{withFileTypes:true})){
        const file=path.join(directory,item.name);
        if(item.isDirectory()){visit(file);continue;}
        if(!/\.(?:ts|tsx|mts|js|css)$/.test(file))continue;
        files++;
        const text=fs.readFileSync(file,'utf8');
        const browser=/[\\/](Renderer|Browser)[\\/]/.test(file);
        const manifest=manifestFor(file);
        const ast=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true);
        function check(specifier,typeOnly=false){
            imports++;
            if(specifier.startsWith('.')){
                const target=path.resolve(path.dirname(file),specifier);
                if(!inside(sourceRoot,target))errors.push(`${file}: import escapes Bundle: ${specifier}`);
                return;
            }
            if(path.isAbsolute(specifier)){errors.push(`${file}: absolute source import ${specifier}`);return;}
            if(isBuiltin(specifier)){
                if(browser||!manifest.modules?.includes(specifier)||!manifest.permissions?.includes('node-modules'))errors.push(`${file}: undeclared host module ${specifier}`);
                return;
            }
            const name=specifier.startsWith('@')?specifier.split('/').slice(0,2).join('/'):specifier.split('/')[0];
            if(name==='electron'||(!dependencies[name]&&!aliases.has(specifier)))errors.push(`${file}: undeclared or privileged dependency ${specifier}`);
            if(!browser&&!typeOnly&&name!=='@kawaikara/site-api')errors.push(`${file}: runtime package imports must use Site API or explicitly granted Node modules: ${specifier}`);
        }
        function walk(node){
            if((ts.isImportDeclaration(node)||ts.isExportDeclaration(node))&&node.moduleSpecifier&&ts.isStringLiteralLike(node.moduleSpecifier))
                check(node.moduleSpecifier.text,node.isTypeOnly||node.importClause?.isTypeOnly);
            else if(ts.isImportEqualsDeclaration(node)&&ts.isExternalModuleReference(node.moduleReference)&&node.moduleReference.expression)check(node.moduleReference.expression.text,node.isTypeOnly);
            else if(ts.isImportTypeNode(node)&&ts.isLiteralTypeNode(node.argument)&&ts.isStringLiteralLike(node.argument.literal))check(node.argument.literal.text,true);
            else if(ts.isCallExpression(node)&&['require','import'].includes(node.expression.getText(ast))&&node.arguments[0]&&ts.isStringLiteralLike(node.arguments[0]))check(node.arguments[0].text);
            ts.forEachChild(node,walk);
        }
        walk(ast);
        if(/(?:window|globalThis)\s*(?:\.\s*kawaikara\b|\[\s*['"]kawaikara['"]\s*\])/.test(text)||/\b__KAWAIKARA_/.test(text)||/__kawaikaraUnifiedPictureInPicture|kawaikara:picture-in-picture-transition/.test(text))
            errors.push(`${file}: host-private bridge, state or build constant; use Site API`);
    }
}
visit(sourceRoot);
if(errors.length){console.error(errors.join('\n'));process.exit(1);}
console.log(`Bundle boundary checked: ${files} source files, ${imports} imports; host access is through Site API.`);
