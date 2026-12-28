#!/usr/bin/env node
// SPDX-License-Identifier: MIT
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, renameSync, openSync, closeSync, fsyncSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { initialize, configuration, ensureBootstrap } from './config.mjs';
import { driverHost } from './driver-host.mjs';
import { coordinator } from './server.mjs';
import { listen, listenLocal, hash, request, requireThat, loopbackUrl, notices } from './common.mjs';
import { AccordClient } from './client.mjs';

import { homedir, hostname } from 'node:os';
import { randomUUID } from 'node:crypto';
import { buildSensors,sensorPath } from './native-sensors.mjs';
import { detectClients } from './client-install.mjs';
import { install } from './installer.mjs';
import { ensureAccord } from './product-install.mjs';
import { installService, trimLog } from './service.mjs';
import { profileAt, discover, notice, runAgent, inheritedClient, enrollProfile } from './bootstrap.mjs';
import { connectHost,superviseLinks } from './connect.mjs';
import { validateWorkloadConnector } from './workload-transport.mjs';
import { serveMcp } from './mcp.mjs';
import { version } from './version.mjs';

const argv = process.argv.slice(2), requestedCommand = argv.shift() || 'help';
const separator = argv.indexOf('--'), ownArgs = separator < 0 ? argv : argv.slice(0, separator);
const command = ownArgs.includes('--help') || ownArgs.includes('-h') ? 'help' : requestedCommand;
function option(name, fallback) { const i = ownArgs.indexOf(`--${name}`); return i < 0 ? fallback : ownArgs[i + 1]; }
const home = resolve(option('home', homedir()));
const directory = resolve(option('data', process.env.ACCORD_DATA_DIR || join(home,'.local','share','accord')));
const profilePath = resolve(option('profile', process.env.ACCORD_PROFILE || join(home,'.config','accord','connection.json')));
function ready(value) { if (process.send) process.send({ type: 'ready', ...value }); else console.log(JSON.stringify(value)); }
function child(kind, extra = []) {
  return fork(fileURLToPath(import.meta.url), [kind, '--data', directory, ...extra], { stdio: ['ignore','ignore','inherit','ipc'] });
}
function readyChild(proc) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { proc.kill(); reject(Error('Service startup timed out')); }, 10000);
    proc.once('error', reject); proc.once('exit', code => { clearTimeout(timeout); reject(Error(`Service exited before ready: ${code}`)); });
    proc.on('message', m => { if (m.type === 'ready') { clearTimeout(timeout); resolve(m); } });
  });
}
try {
  if (command === '--version' || command === '-v' || command === 'version') {
    console.log(version);
  } else if (command === 'init') {
    console.log(JSON.stringify(initialize(directory)));
  } else if(command==='ensure'){
    console.log(JSON.stringify(await ensureAccord({home,data:directory,profilePath,dryRun:argv.includes('--dry-run'),start:!argv.includes('--no-start')})));
  } else if (command === 'install') {
    const dryRun=argv.includes('--dry-run');
    if(!existsSync(join(directory,'config.json'))){
      if(dryRun){console.log(JSON.stringify({dryRun:true,initialize:directory,home,steps:['create host identity','install CLI and skill','register MCP','write connection profile'],start:!argv.includes('--no-start')}));process.exit(0);}
      initialize(directory);
    }
    const result=install({home,data:directory,dryRun,clients:option('clients',['codex','claude',...detectClients(home)].join(',')).split(',').filter(Boolean)});
    const awarenessConfig=join(directory,'awareness.json');
    if(!dryRun&&!existsSync(awarenessConfig))writeFileSync(awarenessConfig,JSON.stringify({schema:1,roots:[{source:'codex',path:join(home,'.codex','sessions')},{source:'claude',path:join(home,'.claude','projects')}],summary:null,private:false},null,2)+'\n',{mode:0o600,flag:'wx'});
    result.sensors=buildSensors({output:sensorPath(directory),dryRun});
    if(!argv.includes('--no-start'))result.service=installService({home,data:directory,dryRun,enable:true});
    // A restart recovers held reservations, so an upgrade leaves the moment to the operator.
    // launchd keeps the definition it loaded, so a moved service file needs a reload, not a restart.
    if(result.service?.alreadyRunning)result.next=`Restart Accord to finish an upgrade, when nothing is reserved: ${process.platform!=='darwin'?'systemctl --user restart accord.service':result.service.replaced?`launchctl bootout gui/$(id -u)/org.enntity.accord && launchctl bootstrap gui/$(id -u) '${result.service.path}'`:'launchctl kickstart -k gui/$(id -u)/org.enntity.accord'}`;
    console.log(JSON.stringify(result,null,2));
  } else if(command==='session'){
    const path=resolve(option('session-file',join(home,'.config','accord','shell-session.json')));
    if(argv[0]==='open'){
      requireThat(!existsSync(path),'SESSION_EXISTS','Close the existing session or select another --session-file');
      let native;
      if(option('native')){
        const [source,nativeId]=option('native').split(':',2);
        requireThat(source&&nativeId&&/^[a-z0-9-]{1,64}$/.test(source)&&nativeId.length<=200,'INVALID_INPUT','Use --native SOURCE:ID');
        native={source,id:nativeId};
      }
      const c=await enrollProfile(profilePath,{label:option('label','shell agent'),harness:option('harness','cli'),client:'cli',nativeIdentity:native});
      mkdirSync(dirname(path),{recursive:true,mode:0o700});
      writeFileSync(path,JSON.stringify({schema:1,url:c.url,...c.session}),{mode:0o600,flag:'wx'});
      console.log(JSON.stringify({sessionFile:path,...await c.bootstrap()},null,2));
    }else{
      requireThat(argv[0]==='close','INVALID_COMMAND','Use session open or session close');
      process.env.ACCORD_SESSION_FILE=path;await inheritedClient().closeSession();rmSync(path);console.log(JSON.stringify({closed:true}));
    }
  } else if(command==='workload'&&argv[0]==='policy'){
    const config=configuration(directory),endpoints=JSON.parse(readFileSync(join(directory,'endpoints.json'),'utf8'));
    const c=new AccordClient(endpoints.local??endpoints.coordinator,config.readToken('admin'));const me=await c.me();requireThat(me.role==='admin','FORBIDDEN','Operator required',403);
    const body=JSON.parse(readFileSync(option('file'),'utf8'));
    requireThat(body.schema===1&&body.hosts&&body.resources,'WORKLOAD_POLICY','Expected schema 1, hosts and resources');
    for(const connector of Object.values(body.hosts))validateWorkloadConnector(connector);
    const catalog=await c.resources();
    for(const [id,r]of Object.entries(body.resources)){
      requireThat(catalog.resources.some(x=>x.localId===id&&!x.manager),'WORKLOAD_POLICY','Policy must name a registered local resource');
      requireThat(Array.isArray(r.hosts)&&r.hosts.length>0&&r.hosts.length<=16&&r.hosts.every(h=>body.hosts[h])&&Array.isArray(r.plugins)&&r.plugins.every(p=>['docker-container','systemd-user-unit'].includes(p)),'WORKLOAD_POLICY','Invalid resource connector policy');
    }
    const target=join(directory,'workload-policy.json'),temporary=target+'.'+randomUUID();
    writeFileSync(temporary,JSON.stringify(body,null,2)+'\n',{mode:0o600,flag:'wx'});
    const fd=openSync(temporary,'r');try{fsyncSync(fd);}finally{closeSync(fd);}renameSync(temporary,target);
    const dd=openSync(directory,'r');try{fsyncSync(dd);}finally{closeSync(dd);}
    console.log(JSON.stringify({installed:true,resources:Object.keys(body.resources),hosts:Object.keys(body.hosts)}));
  } else if(command==='workload'&&argv[0]==='adopt'){
    const config=configuration(directory),endpoints=JSON.parse(readFileSync(join(directory,'endpoints.json'),'utf8'));
    const body=JSON.parse(readFileSync(option('file'),'utf8'));body.key=body.key??option('key',randomUUID());
    console.log(JSON.stringify(await new AccordClient(endpoints.local??endpoints.coordinator,config.readToken('admin')).adoptWorkloads(body),null,2));
  } else if(['announce','find','send','inbox','read','sent','reserve','reservation','release','extend','workload'].includes(command)){
    process.env.ACCORD_SESSION_FILE=option('session-file',process.env.ACCORD_SESSION_FILE??join(home,'.config','accord','shell-session.json'));
    const c=inheritedClient(),key=option('key',randomUUID()),host=option('host'),id=option('id');let result;
    if(command==='announce')result=await c.announce({key,label:option('label','agent'),activity:option('activity','available'),state:option('state',undefined),location:option('location',process.cwd()),capabilities:option('capabilities','').split(',').filter(Boolean)});
    if(command==='find')result=await c.find(option('query',''));
    if(command==='send')result=await c.send(option('to'),option('text'),{key,kind:argv.includes('--notify')?'notification':'message'});
    if(command==='inbox')result=await c.waitInbox(Number(option('wait-ms',0)));
    if(command==='read')result=await c.read(id);
    if(command==='sent')result=await c.sent(id);
    const timing={...(option('duration-ms')!==undefined?{durationMs:Number(option('duration-ms'))}:{}),...(option('lease-ms')!==undefined?{leaseMs:Number(option('lease-ms'))}:{})};
    if(command==='reserve')result=await c.reserve(option('resource'),{key,host,purpose:option('purpose','reserved'),...timing,waitMs:Number(option('queue-ms',3600000))});
    if(command==='reservation')result=await c.reservation(id,host);
    if(command==='release')result=await c.release(id,{key,host});
    if(command==='extend')result=await c.extend(id,{key,host,...timing});
    if(command==='workload'){
      const actions={start:'start',status:'process',register:'workload-register',launch:'workload-launch',list:'workload-list'};
      requireThat(actions[argv[0]],'INVALID_COMMAND','Use workload start, status, register, launch, list or adopt');
      result=await c.collaborate(actions[argv[0]],{id,key,...(argv[0]==='register'?{targets:JSON.parse(readFileSync(option('file'),'utf8')).targets}:{}),...(argv[0]==='launch'?{workload:option('workload')}:{})},host);
    }
    console.log(JSON.stringify(result,null,2));
  } else if(['schedule','schedules','unschedule','publish'].includes(command)){
    process.env.ACCORD_SESSION_FILE=option('session-file',process.env.ACCORD_SESSION_FILE??join(home,'.config','accord','shell-session.json'));
    const c=inheritedClient(),key=option('key',randomUUID()),host=option('host');let result;
    const duration=v=>{const m=/^(\d+)(s|m|h|d)$/.exec(v);requireThat(m,'INVALID_INPUT',`Use a duration like 30m, 1h or 7d, not ${v}`);return Number(m[1])*{s:1000,m:60000,h:3600000,d:86400000}[m[2]];};
    if(command==='schedule'){
      const body={key,text:option('text'),wake:argv.includes('--wake')?true:undefined};
      requireThat(body.text,'TEXT_REQUIRED','Use --text TEXT');
      if(option('to'))body.to=option('to');
      if(option('max'))body.maxFires=Number(option('max'));
      if(option('expires'))body.expiresInMs=duration(option('expires'));
      const on=option('on');
      if(option('at')){body.at=Date.parse(option('at'));requireThat(Number.isFinite(body.at),'INVALID_INPUT','Use --at ISO timestamp');}
      else if(option('in'))body.inMs=duration(option('in'));
      else if(option('every'))body.everyMs=duration(option('every'));
      else if(on){
        const parts=on.split(':'),kind=parts[0];
        if(kind==='reservation'){
          const maybe=parts.at(-1);
          if(parts.length>2&&/^(active|released)(,(active|released))*$/.test(maybe))body.on={event:'reservation',resource:parts.slice(1,-1).join(':'),states:maybe.split(',')};
          else body.on={event:'reservation',resource:parts.slice(1).join(':')};
        }else if(kind==='job'){
          const maybe=parts.at(-1);
          if(parts.length>2&&/^(working|waiting|done|failed|cancelled)(,(working|waiting|done|failed|cancelled))*$/.test(maybe))body.on={event:'job',job:parts.slice(1,-1).join(':'),states:maybe.split(',')};
          else body.on={event:'job',job:parts.slice(1).join(':')};
        }else if(kind==='idle'){
          requireThat(parts.length>=3,'INVALID_INPUT','Use --on idle:SESSION:MINUTES');
          const minutes=Number(parts.at(-1));requireThat(Number.isFinite(minutes)&&minutes>=1,'INVALID_INPUT','Idle minutes must be a positive number');
          body.on={event:'idle',session:parts.slice(1,-1).join(':'),idleMs:Math.round(minutes*60000)};
        }else if(kind==='topic'){body.on={event:'topic',topic:on.slice('topic:'.length)};}
        else requireThat(false,'INVALID_INPUT','Use --on reservation:RES[:states]|job:ID[:states]|idle:SESSION:MIN|topic:NAME');
      } else requireThat(false,'INVALID_INPUT','Use --at ISO, --in 30m, --every 1h or --on EVENT');
      result=await c.collaborate('schedule',body,host);
    }
    if(command==='schedules')result=await c.collaborate('schedules',{all:argv.includes('--all')},host);
    if(command==='unschedule'){requireThat(option('id'),'ID_REQUIRED','Use --id ID');result=await c.collaborate('schedule-cancel',{id:option('id')},host);}
    if(command==='publish'){requireThat(option('topic'),'TOPIC_REQUIRED','Use --topic NAME');result=await c.collaborate('topic-publish',{key,topic:option('topic'),text:option('text')},host);}
    console.log(JSON.stringify(result,null,2));
  } else if(command==='messenger'){
    process.env.ACCORD_SESSION_FILE=option('session-file',process.env.ACCORD_SESSION_FILE??join(home,'.config','accord','shell-session.json'));
    const c=inheritedClient(),key=option('key',randomUUID()),[action,principal]=argv;
    requireThat(['claim','release','claims','inbox','reply'].includes(action),'INVALID_COMMAND','Use messenger claim|release PRINCIPAL, claims, inbox, or reply --delivery ID [--body-file FILE]');
    if(['claim','release'].includes(action))requireThat(principal,'PRINCIPAL_REQUIRED',`Use messenger ${action} PRINCIPAL`);
    const result=action==='inbox'?await c.collaborate('messenger-inbox',{...(principal?{principal}:{})})
      :action==='reply'?await c.collaborate('messenger-reply',{deliveryId:option('delivery'),...(option('body-file')?{body:readFileSync(option('body-file'),'utf8')}:{})})
      :await c.collaborate('messenger-claim',{key,...(action==='claims'?{}:{principal}),...(action==='release'?{release:true}:{}),...(argv.includes('--backlog')?{backlog:true}:{})});
    console.log(JSON.stringify(result,null,2));
  } else if(['sessions','session-read','report','jobs','job','ask','question','overseer','snooze','title'].includes(command)){
    process.env.ACCORD_SESSION_FILE=option('session-file',process.env.ACCORD_SESSION_FILE??join(home,'.config','accord','shell-session.json'));
    const c=inheritedClient(),body=option('input')?JSON.parse(readFileSync(option('input'),'utf8')):{};
    const op={report:'session-report',snooze:'session-snooze',title:'session-title'}[command]??command;
    console.log(JSON.stringify(await c.collaborate(op,{...body,...(option('id')?{id:option('id')}:{}),...(option('query')?{query:option('query')}:{}),key:option('key',randomUUID())},option('host')),null,2));
  } else if(['policy','signal','privacy'].includes(command)){
    const config=configuration(directory),endpoints=JSON.parse(readFileSync(join(directory,'endpoints.json'),'utf8'));
    const body=option('input')?JSON.parse(readFileSync(option('input'),'utf8')):{};
    const operation={policy:'overseer-rule',signal:'overseer-signal',privacy:'source-privacy'}[command];
    if(command==='privacy'){body.source=option('source');requireThat(argv.includes('--on')!==argv.includes('--off'),'INVALID_INPUT','Specify --on or --off');body.private=argv.includes('--on');}
    console.log(JSON.stringify(await request(endpoints.local??endpoints.coordinator,config.readToken('admin'),'/v1/collaboration',{operation,args:{...body,key:option('key',randomUUID())}}),null,2));
  } else if(command==='connect'||command==='disconnect'){
    console.log(JSON.stringify(await connectHost({host:argv[0],home,data:directory,remoteCli:option('remote-cli'),remoteNode:option('remote-node'),remoteData:option('remote-data'),disconnect:command==='disconnect'}),null,2));
  } else if(command==='link'){
    requireThat(argv.includes('--stdin'),'INPUT_REQUIRED','Supply the private link descriptor through stdin');
    const body=JSON.parse(readFileSync(0,'utf8')),config=configuration(directory),endpoints=JSON.parse(readFileSync(join(directory,'endpoints.json'),'utf8'));
    console.log(JSON.stringify(await request(endpoints.local??endpoints.coordinator,config.readToken('admin'),body.remove?'/v1/links/remove':'/v1/links',{...body,key:randomUUID()})));
  } else if(command==='share-sessions'){
    const config=configuration(directory),endpoints=JSON.parse(readFileSync(join(directory,'endpoints.json'),'utf8'));
    console.log(JSON.stringify(await request(endpoints.local??endpoints.coordinator,config.readToken('admin'),'/v1/links/share',{key:randomUUID(),authority:option('host'),share:!argv.includes('--off')})));
  } else if(command==='descriptor'){
    const config=configuration(directory),endpoints=JSON.parse(readFileSync(join(directory,'endpoints.json'),'utf8'));
    console.log(JSON.stringify({authority:config.authority,url:endpoints.coordinator}));
  } else if (command === 'service') {
    requireThat(argv[0]==='install','INVALID_COMMAND','Use accord service install [--enable] [--dry-run]');
    console.log(JSON.stringify(installService({home,data:directory,enable:argv.includes('--enable'),dryRun:argv.includes('--dry-run')}),null,2));
  } else if (command === 'mcp') {
    await serveMcp(profilePath);
  } else if (command === 'run') {
    const separator=argv.indexOf('--');requireThat(separator>=0,'COMMAND_REQUIRED','Use accord run -- COMMAND [ARGS]');
    process.exitCode=await runAgent(profilePath,argv[separator+1],argv.slice(separator+2));
  } else if (['claim','wait','inspect','checkpoint','renew','write','finish','process-start','process-status'].includes(command)) {
    const client=inheritedClient(),key=option('key');
    if(!['inspect','process-status'].includes(command))requireThat(key,'KEY_REQUIRED','Supply --key for safe retries');
    const claimId=option('claim');let result;
    if(command==='claim'||command==='wait'){
      const options={key,taskId:option('task'),resource:option('resource'),leaseMs:Number(option('lease-ms',10000))};
      result=command==='claim'?await client.claim(options):await client.waitClaim({...options,waitMs:Number(option('wait-ms',20000))});
      delete result.resourceToken;delete result.driverUrl;
    }
    if(command==='inspect'){result=await client.inspect(claimId);delete result.resourceToken;delete result.driverUrl;}
    if(command==='checkpoint')result=await client.checkpoint(claimId,option('note'),key);
    if(command==='renew')result=await client.renew(claimId,Number(option('lease-ms',10000)),key);
    if(command==='write')result=await client.writeViaHost({id:claimId},readFileSync(option('input'),'utf8'),key);
    if(command==='process-start')result=await client.startProcess(claimId,key);
    if(command==='process-status')result=await client.processStatus(claimId);
    if(command==='finish')result=await client.finish(claimId,option('receipt'),key);
    console.log(JSON.stringify(result,null,2));
  } else if (command === 'context') {
    console.log(JSON.stringify(await inheritedClient().bootstrap(),null,2));
  } else if (command === 'host' || command === 'doctor') {
    try {
      const host=await discover(profileAt(profilePath));
      if(command==='doctor')console.log(JSON.stringify({status:(host.resources??[host.resource]).every(r=>r.driver==='reachable'&&r.state!=='unknown')?'ready':'degraded',host,profile:profilePath,
        integration:'Connection and authority checked. Restart harnesses after installation; harness loading is not observable here.'},null,2));
      else console.log(argv.includes('--notice')?notice(host):JSON.stringify(host,null,2));
    } catch(error){
      if(argv.includes('--notice')){console.log('Accord: ownership UNKNOWN; host discovery unavailable. Do not infer availability.');process.exitCode=1;}
      else throw error;
    }
  } else if (command === 'join' || command === 'leave') {
    const config=configuration(directory),endpoints=JSON.parse(readFileSync(join(directory,'endpoints.json'),'utf8'));
    const authority=option('authority');requireThat(authority,'AUTHORITY_REQUIRED','Provide --authority from the peer host descriptor');
    const body=command==='join'?{key:randomUUID(),authority,url:loopbackUrl(option('url')),
      credential:readFileSync(option('discovery-file'),'utf8').trim()}:{key:randomUUID(),authority};
    console.log(JSON.stringify(await request(endpoints.local??endpoints.coordinator,config.readToken('admin'),command==='join'?'/v1/peers':'/v1/peers/remove',body),null,2));
  } else if (command === 'resource' || command === 'plugins') {
    const config=configuration(directory),endpoints=JSON.parse(readFileSync(join(directory,'endpoints.json'),'utf8'));
    requireThat(command==='plugins'||['list','register','remove'].includes(argv[0]),'INVALID_COMMAND','Use resource list, resource register --file MANIFEST, or resource remove --id NAME');
    const body=command==='plugins'?undefined:argv[0]==='register'?{key:option('key',randomUUID()),manifest:JSON.parse(readFileSync(option('file'),'utf8'))}:argv[0]==='remove'?{id:option('id')}:undefined;
    console.log(JSON.stringify(await request(endpoints.local??endpoints.coordinator,config.readToken('admin'),command==='plugins'?'/v1/plugins':argv[0]==='remove'?'/v1/resources/remove':'/v1/resources',body),null,2));
  } else if (command === 'telemetry'||command === 'machine') {
    const session=option('session-file',process.env.ACCORD_SESSION_FILE);let client;
    if(session){process.env.ACCORD_SESSION_FILE=session;client=inheritedClient();}
    else{const p=profileAt(profilePath);await discover(p);client=new AccordClient(p.url,readFileSync(p.discoveryFile,'utf8').trim());}
    console.log(JSON.stringify(await client[command==='machine'?'metadata':'telemetry'](option('host')),null,2));
  } else if (command === 'network') {
    const config=configuration(directory),endpoints=JSON.parse(readFileSync(join(directory,'endpoints.json'),'utf8'));
    console.log(JSON.stringify(await request(endpoints.local??endpoints.coordinator,config.readToken('admin'),'/v1/network'),null,2));
  } else if (command === 'retire' || command === 'lifecycle') {
    const config=configuration(directory),endpoints=JSON.parse(readFileSync(join(directory,'endpoints.json'),'utf8'));
    const body=command==='retire'
      ?(requireThat(option('session')||(option('source')&&option('external-id')),'INVALID_COMMAND','Use retire --session ID or --source S --external-id X'),
        {operation:'lifecycle-retire',args:{key:option('key',randomUUID()),...(option('session')?{session:option('session')}:{source:option('source'),externalId:option('external-id')}),reason:option('reason')}})
      :(requireThat(argv[0]==='sweep','INVALID_COMMAND','Use lifecycle sweep [--dry-run]'),
        {operation:'lifecycle-sweep',args:{key:option('key',randomUUID()),dryRun:argv.includes('--dry-run')}});
    console.log(JSON.stringify(await request(endpoints.local??endpoints.coordinator,config.readToken('admin'),'/v1/collaboration',body),null,2));
  } else if (command === 'driver') {
    const config = configuration(directory), driver = driverHost(directory,config.readToken('driver-control'));
    const server = driver.server;
    const url = await listen(server, Number(option('port', 0)));
    ready({ url, instance: driver.status().instance });
    let stopping = false;
    const stop = () => { if (stopping) return; stopping = true; server.closeAllConnections(); server.close(() => { driver.close(); process.exit(0); }); };
    process.on('SIGTERM', stop); process.on('SIGINT', stop);
  } else if (command === 'serve') {
    const authority=ensureBootstrap(directory);
    const config = configuration(directory);
    const service = coordinator({ db: join(directory, 'coordinator.sqlite'), claimSecret: config.readToken('claim-secret'),
      driverUrl: option('driver-url', 'http://127.0.0.1:8788'), driverToken: config.readToken('driver-control'), driverInstance: config.driverInstance,
      leaderMs: Number(option('leader-ms', 5000)), hostName:option('name',hostname()), linksDir:process.env.ACCORD_LINKS_DIR });
    const url = await listen(service.server, Number(option('port', 0))), local = await listenLocal(service.server, directory);
    writeFileSync(join(directory,'endpoints.json'),JSON.stringify({coordinator:url,authority,...(local?{local:local.url}:{})}),{mode:0o600});
    ready({ url, authority, local: local?.url });
    let stopping = false;
    const stop = async (code = 0) => {
      if (stopping) return; stopping = true;
      const timeout = setTimeout(() => process.exit(code || 1), 5000);
      timeout.unref(); local?.close();
      try { await service.close(); } catch { code = 1; }
      process.exit(code);
    };
    service.failed.then(error => {
      console.error(JSON.stringify({event:'coordinator.failed',code:error.code,sqliteCode:error.errcode,message:error.message}));
      void stop(1);
    });
    process.on('SIGTERM', () => void stop()); process.on('SIGINT', () => void stop());
  } else if (command === 'up') {
    configuration(directory); // explicit initialization; no overwrite or hidden enrollment
    try{trimLog(directory);}catch{/* A log that cannot be trimmed must not stop the service. */}
    const note=(event,detail)=>console.error(JSON.stringify({at:new Date().toISOString(),event,...detail}));
    note('service.starting',{version});
    const driver = child('driver', ['--port', option('driver-port', '8788')]);
    let service,links,stopping=false;
    const stop = () => { if (stopping) return; stopping = true; links?.stop(); service?.kill('SIGTERM'); driver.kill('SIGTERM'); };
    const exited = proc => proc.exitCode !== null || proc.signalCode !== null ? Promise.resolve() : new Promise(r => proc.once('exit', r));
    process.on('SIGTERM', stop); process.on('SIGINT', stop);
    try {
      const d = await readyChild(driver);
      service = child('serve', ['--driver-url', d.url, '--port', option('port', '8787')]);
      const s = await readyChild(service);
      writeFileSync(join(directory, 'endpoints.json'), JSON.stringify({ coordinator: s.url, driver: d.url, ...(s.local ? { local: s.local } : {}) }), { mode: 0o600 });
      ready({ url: s.url, data: directory, adminTokenFile: join(directory, 'admin.token') });
      // Saved links belong to the installed host, never to a scratch --data directory.
      if(existsSync(profilePath)&&JSON.parse(readFileSync(profilePath,'utf8')).authority===configuration(directory).authority)links=superviseLinks({home,data:directory});
      // The supervisor shuts down its owned children when either service exits.
      await Promise.race([exited(driver), exited(service)]);
      if (!stopping) {
        process.exitCode=1; // Let the service manager restart after an unexpected child exit.
        for(const [name,proc] of Object.entries({driver,coordinator:service}))if(proc.exitCode!==null||proc.signalCode!==null)note('service.child_exited',{child:name,code:proc.exitCode,signal:proc.signalCode});
      }
    } finally {
      // Exit only once both have let go of their ports, so a restart never meets a held one.
      // One that ignores the request is killed after five seconds rather than hanging the stop.
      stop();
      const children=[driver,service].filter(Boolean),stuck=setTimeout(()=>children.forEach(c=>c.kill('SIGKILL')),5000);
      await Promise.all(children.map(exited)); clearTimeout(stuck);
    }
  } else if (['board','submit','pause','resume','artifact'].includes(command)) {
    const inherited=Boolean(process.env.ACCORD_SESSION_FILE);
    const config = inherited ? null : configuration(directory);
    const endpoints = inherited ? null : JSON.parse(readFileSync(join(directory, 'endpoints.json'), 'utf8'));
    const client = inherited ? inheritedClient() : new AccordClient(endpoints.local ?? endpoints.coordinator, config.readToken('admin'));
    if(command==='artifact')requireThat(!inherited,'FORBIDDEN','Artifact administration is not a worker-session operation',403);
    let result;
    if (command === 'board') result = await client.board();
    if (command === 'pause' || command === 'resume') result = await client.pause(command === 'pause');
    if (command === 'submit') {
      const input = readFileSync(option('input'), 'utf8'), expected = readFileSync(option('expected'), 'utf8');
      result = await client.submit({ title: option('title', 'Artifact task'), input, expectedHash: hash(expected),resource:option('resource','artifact') });
    }
    if (command === 'artifact') result = await request(endpoints.driver, config.readToken('driver-control'), `/control/artifacts/${option('receipt')}`);
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`Accord ${version} — discover, message, share; Node 22.16+\n\n  accord install [--no-start] [--dry-run] [--clients codex,claude,opencode,grok,omp,hermes,zcode,dsh,antigravity]\n  accord connect|disconnect SSH_HOST\n  accord share-sessions --host AUTHORITY [--off]\n  accord session open --label NAME [--session-file FILE] [--native SOURCE:ID]\n  accord session close [--session-file FILE]\n  accord announce --label NAME --activity TEXT [--capabilities a,b]\n  accord find [--query TEXT]\n  accord send --to ADDRESS --text TEXT [--notify] [--key KEY]\n  accord schedule --text TEXT [--to ADDR] (--at ISO|--in 30m|--every 1h|--on reservation:RES[:active|released]|job:ID[:states]|idle:SESSION:MIN|topic:NAME) [--wake] [--expires 7d] [--max N] [--host AUTHORITY] [--key KEY]\n  accord schedules [--all] [--host AUTHORITY]\n  accord unschedule --id ID [--host AUTHORITY]\n  accord publish --topic NAME [--text TEXT]\n  accord messenger claim [--backlog]|release PRINCIPAL | claims | inbox | reply --delivery ID [--body-file FILE]\n  accord inbox [--wait-ms 3600000]\n  accord read --id DELIVERY_ID\n  accord sent --id MESSAGE_ID\n  accord reserve --resource ADDRESS --purpose TEXT [--duration-ms MS] [--key KEY]\n  accord reservation|release --id ID [--host AUTHORITY]\n  accord extend --id ID [--host AUTHORITY] [--duration-ms MS]\n  accord workload start|status|list --id ID [--host AUTHORITY]\n  accord workload register --id ID --file TARGETS.json [--host AUTHORITY]\n  accord workload launch --id ID --workload BINDING_ID [--host AUTHORITY]\n  accord workload policy --data DIR --file POLICY.json (operator only)\n  accord workload adopt --data DIR --file ADOPTION.json (operator only)\n  accord resource list|register --file MANIFEST\n  accord resource remove --id NAME\n  accord plugins\n  accord process-start|process-status --claim ID [--key KEY]\n  accord doctor\n  accord run -- COMMAND [ARGS]\n  accord context\n  accord claim|wait --key KEY [--task ID]\n  accord inspect --claim ID\n  accord checkpoint --claim ID --key KEY --note TEXT\n  accord renew --claim ID --key KEY --lease-ms MS\n  accord write --claim ID --key KEY --input FILE\n  accord finish --claim ID --key KEY --receipt ID\n  accord host [--notice]\n  accord mcp\n  accord service install [--enable]\n  accord join --url LOOPBACK --authority ID --discovery-file FILE\n  accord leave --authority ID\n  accord sessions [--query TEXT] [--host AUTHORITY]\n  accord session-read --id ID\n  accord retire --session ID --reason R | --source S --external-id X --reason R\n  accord lifecycle sweep [--dry-run]\n  accord report|job|ask|snooze --input JSON_FILE\n  accord jobs|overseer\n  accord policy|signal --input JSON_FILE\n  accord privacy --source SOURCE --on|--off\n  accord question --id ID\n  accord telemetry|machine [--host AUTHORITY]\n  accord network\n  accord init --data DIR\n  accord up --data DIR [--port 8787] [--driver-port 8788]\n  accord board --data DIR\n  accord submit --data DIR --input FILE --expected FILE [--title TEXT]\n  accord pause|resume --data DIR\n  accord artifact --data DIR --receipt ID\n\nOutput is JSON except help and --notice; run inherits its child's output. init creates an admin identity; agents enroll their own sessions.\nRun npm run demo for the isolated two-process recovery proof. No model or GPU is required.`);
  }
} catch (error) {
  console.error(JSON.stringify({ error: { code: error.code || 'STARTUP_FAILED', message: error.message }, ...notices(error) })); process.exit(1);
}
