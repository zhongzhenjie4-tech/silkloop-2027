(()=>{
  'use strict';
  const KEY='silkloop-2027-ledger-public-v1',C=window.TripLedgerCore,copy=v=>JSON.parse(JSON.stringify(v));
  const base=()=>C.normalizeImport(window.TRIP_LEDGER_PUBLIC||{records:[]}).records;
  const budgets=[['air','首段及跨国航空',7543],['intercity','城际与地面接驳',2650],['stay','48晚住宿',3500],['food','餐饮饮水',3000],['tickets','门票、团游与船游',2950],['misc','签证保险装备通讯洗衣明信片',1640],['reserve','机动金',717]].map(([id,label,amount])=>({id,label,amount}));
  let saved={version:1,budget:copy(budgets),records:[],hidden:[],ledger:C.defaults()},warning='',queue=Promise.resolve();
  function validate(input){
    if(!input||input.version!==1||!Array.isArray(input.budget)||!Array.isArray(input.records))throw Error('账本格式无效');
    const budget=budgets.map(b=>{const found=input.budget.find(x=>x.id===b.id);if(!found||!Number.isFinite(Number(found.amount))||Number(found.amount)<0||Number(found.amount)>10000000)throw Error('预算金额无效');return {...b,amount:Math.round(Number(found.amount)*100)/100};});
    const records=C.normalizeImport({records:input.records}).records,hidden=Array.isArray(input.hidden)?input.hidden.filter(id=>typeof id==='string'):[];
    return {version:1,budget,records,hidden,ledger:C.normalizeLedger(input.ledger)};
  }
  try{const raw=localStorage.getItem(KEY);if(raw)saved=validate(JSON.parse(raw));}catch{warning='本机账本读取失败，当前先显示公开已确认花销；原存储未清除。';}
  function getState(){const records=new Map(base().filter(r=>!saved.hidden.includes(r.id)).map(r=>[r.id,r]));for(const r of saved.records)records.set(r.id,r);return copy({...saved,records:[...records.values()]});}
  function update(fn){
    const run=()=>{try{const before=getState(),draft=copy(before),result=fn(draft);if(result?.then)throw Error('更新须同步完成');const next=validate(result||draft),baseline=base(),baselineMap=new Map(baseline.map(r=>[r.id,r]));
      const ids=new Set(next.records.map(r=>r.id));next.hidden=baseline.filter(r=>!ids.has(r.id)).map(r=>r.id);next.records=next.records.filter(r=>!baselineMap.has(r.id)||JSON.stringify(r)!==JSON.stringify(baselineMap.get(r.id)));
      localStorage.setItem(KEY,JSON.stringify(next));saved=next;warning='';window.dispatchEvent(new CustomEvent('tripledgerchange'));return true;
    }catch(error){warning=error.message||'账单未保存';return false;}};
    const result=queue.then(run,run);queue=result.catch(()=>{});return result;
  }

  function portableBackup(){
    const {budget,records,hidden,ledger}=getState();
    return {version:1,budget,records,hidden,ledger};
  }

  function prepareBackup(source){
    const data=C.normalizeImport(source);
    if(!Array.isArray(source)&&source.version!=null&&source.version!==1)throw Error('账本备份版本不兼容。');
    if(!Array.isArray(source)&&source.budget!=null){
      data.budget=validate({version:1,budget:source.budget,records:[]}).budget;
    }
    if(Array.isArray(source.hidden)){
      const baselineIds=new Set(base().map(r=>r.id));
      data.hidden=source.hidden.filter(id=>baselineIds.has(id));
    }
    return data;
  }

  async function mergeBackup(data){
    let added=0;
    const written=await update(s=>{
      const existing=new Map(s.records.map(r=>[r.id,r]));
      const baselineIds=new Set(base().map(r=>r.id));
      const localChanges=new Set([...saved.records.map(r=>r.id),...saved.hidden]);
      for(const record of data.records){
        if(localChanges.has(record.id))continue;
        if(!existing.has(record.id))added++;
        existing.set(record.id,record);
      }
      for(const id of data.hidden||[]){
        if(baselineIds.has(id)&&!localChanges.has(id))existing.delete(id);
      }
      s.records=[...existing.values()];
      if(data.budget){
        s.budget=s.budget.map((category,index)=>category.amount===budgets[index].amount?data.budget[index]:category);
      }
      if(data.ledger){
        const defaults=C.normalizeLedger(null);
        if(s.ledger.rateInfo.kind==='baseline'){
          s.ledger.rates=data.ledger.rates;
          s.ledger.rateDate=data.ledger.rateDate;
          s.ledger.rateInfo=data.ledger.rateInfo;
        }
        const accounts=new Map(s.ledger.accounts.map(a=>[a.id,a]));
        const defaultsById=new Map(defaults.accounts.map(a=>[a.id,a]));
        for(const account of data.ledger.accounts){
          const current=accounts.get(account.id);
          if(!current||JSON.stringify(current)===JSON.stringify(defaultsById.get(account.id)))accounts.set(account.id,account);
        }
        s.ledger.accounts=[...accounts.values()];
        const transfers=new Map(s.ledger.transfers.map(t=>[t.id,t]));
        for(const transfer of data.ledger.transfers)if(!transfers.has(transfer.id))transfers.set(transfer.id,transfer);
        s.ledger.transfers=[...transfers.values()];
      }
      return s;
    });
    if(!written)throw Error(warning||'账本无法写入本机。');
    return added;
  }

  window.TripLedgerStore={KEY,getState,ready:async()=>getState(),update,portableBackup,prepareBackup,mergeBackup,warning:()=>warning,subscribe:fn=>{const h=()=>fn(getState());window.addEventListener('tripledgerchange',h);return ()=>window.removeEventListener('tripledgerchange',h);}};
})();
