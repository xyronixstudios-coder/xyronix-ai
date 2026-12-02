(function(g){
const B=[/\brm\s+[^;&|\n]*(-[a-z]*r|--recursive)[^;&|\n]*\s(\/|\/\*|~\/?|\$HOME|\.|\.\.|\*|\/(home|etc|usr|boot|bin|sbin|lib|lib64|var|opt|root|dev|sys|proc))\/?(\s|$|;|&|\|)/i,
/\bmkfs/i,/\bwipefs\b/i,/\b(fdisk|sfdisk|cfdisk|parted|diskpart)\b/i,/\bdd\b[^;\n]*\bof=\/dev\//i,/>\s*\/dev\/(sd|nvme|hd|mmcblk|vd)/i,/:\(\)\s*\{/,
/\bchmod\s+-R\s+[0-7]+\s+\/(\s|$)/i,/\bchown\s+-R\s+\S+\s+\/(\s|$)/i,/\b(shutdown|reboot|poweroff|halt)\b/i,/\binit\s+[06]\b/i,
/\bformat\s+[a-z]:/i,/\bdel\s+\/[sq]/i,/\brd\s+\/s/i,/Remove-Item[^;\n]*-Recurse[^;\n]*\s(\/|[a-z]:\\?)(\s|$)/i,/\bshred\b[^;\n]*\/dev\//i,/\bcipher\s+\/w/i,/\bmv\s+(\/|~)\s/i,/--no-preserve-root/i,/base64\s+-d[^\n]*\|\s*(sudo\s+)?(ba|z)?sh/i];
const W=[/\bsudo\b/i,/\bsu\b/,/\brm\b/i,/\bmv\b/i,/\bchmod\b/i,/\bchown\b/i,/\bkill(all)?\b/i,/\bpkill\b/i,/\bsystemctl\b/i,/\b(apt|apt-get|dnf|yum|pacman|emerge|zypper|snap|flatpak)\b/i,
/\b(curl|wget)\b[^|\n]*\|\s*(sudo\s+)?(ba|z)?sh/i,/>\s*\/(etc|usr|boot|bin)/i,/\bdel\b/i,/\bRemove-Item\b/i,/\bnpm\s+(i|install)\s+-g/i,/\bpip3?\s+install\b/i,/\beval\b/i];
function risk(c){c=String(c);return B.some(r=>r.test(c))?'block':W.some(r=>r.test(c))?'warn':'ok'}
if(typeof module!='undefined'&&module.exports)module.exports=risk;else g.risk=risk;
})(this);
