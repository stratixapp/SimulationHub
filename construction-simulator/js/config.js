'use strict';
/* Phase B: project-level document control configuration, confidentiality and shared helpers */
const DTYPE_BASE={...DTYPE},NUMFMT={A:{l:'PROJECT-DISCIPLINE-TYPE-0001',t:['PROJ','DISC','TYPE','SEQ']},B:{l:'PROJECT-TYPE-DISCIPLINE-0001',t:['PROJ','TYPE','DISC','SEQ']},C:{l:'PROJECT-DISCIPLINE-0001',t:['PROJ','DISC','SEQ']},D:{l:'PROJECT-TYPE-0001',t:['PROJ','TYPE','SEQ']}};
const CONF=['Public','Internal','Confidential','Restricted'],CONF_ROLES={Restricted:['admin','pm','dc','contracts'],Confidential:['admin','pm','dc','contracts','qaqc','plan','consultant','client']};
const DRILL={on:false},CFV={soon:7};
const FOLDERS_BASE=[...FOLDERS];
function applyCfg(p){FOLDERS.length=0;FOLDERS.push(...FOLDERS_BASE,...((p&&p.extraFolders)||[]));FPERM=(p&&p.folderPerm)||{};CFV.soon=(p&&p.soonDays)||7;TH.l2=(p&&p.esc2)||7;TH.l3=(p&&p.esc3)||14;for(const k of Object.keys(DTYPE))delete DTYPE[k];Object.assign(DTYPE,DTYPE_BASE);if(p)(p.extraTypes||[]).forEach(t=>DTYPE[t.code]=t.name)}
function canSee(d){const l=CONF_ROLES[d.conf||'Internal'];return!l||!S.user||l.includes(S.user.role)||d.createdBy===S.user.id||d.resp===S.user.id}
