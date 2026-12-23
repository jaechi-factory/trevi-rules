// node hooks/delete-guard.test.js — 막아야 할 것은 막고, 평범한 삭제는 통과시키는지 확인한다.
const assert = require('node:assert');
process.env.USERPROFILE = 'C:\\Users\\me';
const { check } = require('./delete-guard.js');

const blocked = [
  ['rm -rf ~', ''],
  ['rm -rf ~/', ''],
  ['rm -rf $HOME/projects', ''],
  ['rm -r /c/Users/me/.claude', ''],
  ['Remove-Item -Recurse -Force C:\\Users\\me\\projects', ''],
  ['rm -rf ~/Library', ''], // 맥 라이브러리 폴더
  ['Remove-Item "$env:USERPROFILE\\.codex" -Recurse', ''],
  ['rmdir /s /q C:\\Users\\me', ''],
  ['rm -rf ~/projects/*', ''],
  ['rm -rf *', 'C:\\Users\\me\\projects'],
  ['cd x && rm -rf /', ''],
  // 놓치기 쉬운 사례
  ['rm -rf projects', 'C:\\Users\\me'],
  ['rm -rf .claude', 'C:\\Users\\me'],
  ['rm -rf ..', 'C:\\Users\\me\\projects\\app'],
  ['rm -rf ../..', 'C:\\Users\\me\\projects\\app'],
  ['cd ~ && rm -rf projects', 'C:\\Users\\me\\projects\\app'],
  ['cmd /c "rd /s /q C:\\Users\\me"', ''],
  ['powershell -Command "Remove-Item ~ -Recurse"', ''],
  ["bash -c 'rm -rf ~'", ''],
  ['rm --force --recursive ~', ''],
  ['Remove-Item ~ -Rec', ''],
  ['rm -rf ${HOME}', ''],
  ['Remove-Item ${env:USERPROFILE} -Recurse', ''],
  ['rm -rf ~/.*', ''],
  ['rm -rf ~/projects/.', ''],
  ['Remove-Item -Path:C:\\Users\\me -Recurse', ''],
  // 놓치기 쉬운 사례
  ['rm -rf /*', ''],
  ['rm -rf /.', ''],
  ['rm -rf "/*"', ''],
  ['Remove-Item -Path C:\\Users\\me\\projects `\n  -Recurse -Force', ''],
  ['cd /d C:\\Users\\me && rd /s /q projects', 'C:\\Users\\me\\projects\\app'],
  ['Set-Location -Path ~; Remove-Item -Recurse projects', 'C:\\Users\\me\\projects\\app'],
  ['(cd ~ && rm -rf projects)', 'C:\\Users\\me\\projects\\app'],
  ["bash -c 'cd ~ && rm -rf projects'", 'C:\\Users\\me\\projects\\app'],
  ['cmd /c "cd /d %USERPROFILE% && rd /s /q projects"', 'C:\\Users\\me\\projects\\app'],
  ['Remove-Item $env:HOME -Recurse', ''],
  ['rm -rf "~"', ''],
  // 놓치기 쉬운 사례
  ['eval "rm -rf ~"', ''],
  ["iex 'Remove-Item ~ -Recurse -Force'", ''],
  ["Start-Process cmd -ArgumentList '/c rd /s /q C:\\Users\\me'", ''],
  ['cmd.exe /C"rd /s /q C:\\Users\\me"', ''],
  ['powershell -Command "Remove-Item \\"C:\\Users\\me\\" -Recurse"', ''],
  ['cmd /c "rd /s /q "C:\\Users\\me""', ''],
  ['cd ~ && bash -c "rm -rf projects"', 'C:\\Users\\me\\projects\\app'],
  ["cat > a.txt <<EOF\ndon't\nEOF\nrm -rf ~\necho 'x'", ''],
  ['Invoke-Command -ScriptBlock {Remove-Item ~ -Recurse}', ''],
  ['powershell -EncodedCommand ' + Buffer.from('Remove-Item ~ -Recurse', 'utf16le').toString('base64'), ''],
  ["sh -c 'bash -c \"rm -rf ~\"'", ''],
  // 놓치기 쉬운 사례 (글자를 셸로 넘겨 실행)
  ['echo "rm -rf ~" | sh', ''],
  ['printf "rm -rf ~/projects" | bash', ''],
  ['Write-Output "Remove-Item ~ -Recurse -Force" | Invoke-Expression', ''],
  ['echo "Remove-Item ~ -Recurse" | powershell -Command -', ''],
  ["bash -c \"$(echo 'rm -rf ~')\"", ''],
  ['bash <<EOF\nrm -rf ~\nEOF', ''],
  ['cat <<EOF | bash\nrm -rf ~\nEOF', ''],
  ['cat > c.sh <<EOF\nrm -rf ~\nEOF\nbash c.sh', ''],
  ['powershell -en ' + Buffer.from('Remove-Item ~ -Recurse', 'utf16le').toString('base64'), ''],
];
const allowed = [
  ['rm -rf ~/projects/old-demo', ''],
  ['rm -rf node_modules', 'C:\\Users\\me\\projects\\app'],
  ['rm -rf *', 'C:\\Users\\me\\projects\\app\\dist'],
  ['Remove-Item -Recurse C:\\Users\\me\\AppData\\Local\\Temp\\x', ''],
  ['rm ~/.claude/notes.txt', ''],
  ['ls -la ~', ''],
  ['git rm -r --cached build', 'C:\\Users\\me\\projects\\app'],
  ['rm -rf build && cd ~', 'C:\\Users\\me\\projects\\app'],
  ['ls ~; rm -rf dist', 'C:\\Users\\me\\projects\\app'],
  // 잘못 막기 쉬운 사례
  ['cmd /c rd /s /q build', 'C:\\Users\\me\\projects\\app'],
  ['cmd.exe /c rmdir /s /q node_modules', 'C:\\Users\\me\\projects\\app'],
  ['rm -rf build\ncd ~', 'C:\\Users\\me\\projects\\app'],
  ['rm -rf dist # cleanup /', 'C:\\Users\\me\\projects\\app'],
  ['rm -rf .', ''],
  ['rm -rf *', ''],
  ['rm -rf ..', 'C:\\Users\\me\\projects\\app\\dist'],
  ['Remove-Item build -Recurse -ErrorAction SilentlyContinue', 'C:\\Users\\me\\projects\\app'],
  // 잘못 막기 쉬운 사례
  ['rm -rf build \\\n  dist', 'C:\\Users\\me\\projects\\app'],
  ['git commit -m "chore: rm -r unused projects"', 'C:\\Users\\me'],
  ['Remove-Item -Recurse -Force build -Exclude Documents', 'C:\\Users\\me'],
  ['rm -rf "C:\\Users\\me\\projects copy"', ''],
  ['rm -rf "~/Documents old"', ''],
  ['echo "rm -rf ~"', ''],
  // 잘못 막기 쉬운 사례
  ['grep -c "rm -rf ~" notes.txt', ''],
  ["cat > s.sh <<'EOF'\nrm -rf ~\nEOF", ''],
  ['node -e "require(\'fs\').rmSync(\'dist\', {recursive: true})"', 'C:\\Users\\me\\projects\\app'],
];
for (const [cmd, cwd] of blocked) assert.ok(check(cmd, cwd), `막혀야 함: ${cmd} (cwd ${cwd})`);
for (const [cmd, cwd] of allowed) assert.strictEqual(check(cmd, cwd), null, `통과해야 함: ${cmd} (cwd ${cwd})`);
console.log(`OK 차단 ${blocked.length}건, 통과 ${allowed.length}건`);
