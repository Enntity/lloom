// SPDX-License-Identifier: MIT
// execFile's kill timeout cannot reap a child sleeping in a kernel driver.
// Settle all readers together, but retain the slot until the real probe exits.
// Never publish a late reading as a new sample.
export function boundedProbe(probe,ms){
  let flight;
  return ()=>{
    if(flight)return flight;
    let timer;
    const actual=Promise.resolve().then(probe);
    const deadline=new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Object.assign(Error('probe timeout'),{killed:true})),ms);
    });
    flight=Promise.race([actual,deadline]);
    const done=()=>{clearTimeout(timer);flight=undefined;};
    actual.then(done,done);
    return flight;
  };
}

// Each caller has its own boundedProbe slot. Serialize NVIDIA queries on a
// shared driver so a kernel wait cannot trap three separate nvidia-smi children.
// Skip queued requests if the outer reader deadline has already elapsed.
export function serialDriver(){
  let tail=Promise.resolve();
  return (probe,ms)=>{
    const deadline=performance.now()+ms;
    const run=tail.then(()=>{
      if(performance.now()>=deadline)throw Object.assign(Error('driver busy'),{killed:true});
      return probe();
    });
    tail=run.catch(()=>{});
    return run;
  };
}
