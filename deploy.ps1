$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
function Check($step) { if ($LASTEXITCODE -ne 0) { throw "$step failed (exit $LASTEXITCODE)." } }
if (!(Test-Path .env)) { throw 'Copy .env.example to .env and fill in the Attendee API key and webhook secret first.' }
$cfg = @{}
Get-Content .env | ForEach-Object { if ($_ -match '^\s*([^#=]+?)\s*=(.*)$') { $cfg[$Matches[1].Trim()] = $Matches[2].Trim() } }
foreach ($key in @('USER_NAME','PASSWORD','ATTENDEE_API_KEY','WEBHOOK_SECRET','AWS_REGION','STACK_NAME','MODEL_ID')) { if (!$cfg[$key] -or $cfg[$key] -eq 'REPLACE_ME') { throw "Set $key in .env" } }
if (!$cfg['JWT_SECRET']) { $cfg['JWT_SECRET'] = (node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))").Trim(); Check 'JWT secret creation'; $lines = Get-Content .env; if ($lines -match '^JWT_SECRET=') { $lines = $lines -replace '^JWT_SECRET=.*$', ('JWT_SECRET='+$cfg['JWT_SECRET']) } else { $lines += 'JWT_SECRET='+$cfg['JWT_SECRET'] }; $lines | Set-Content .env -Encoding utf8 }
$region = $cfg['AWS_REGION']; $stack = $cfg['STACK_NAME']
aws sts get-caller-identity --region $region --no-cli-pager; Check 'AWS identity check'
node --test backend/core.test.mjs; Check 'Backend tests'
sam validate --region $region; Check 'SAM validation'
sam build; Check 'SAM build'
$params = @("UserName=$($cfg['USER_NAME'])", "LoginPassword=$($cfg['PASSWORD'])", "JwtSecret=$($cfg['JWT_SECRET'])", "AttendeeApiKey=$($cfg['ATTENDEE_API_KEY'])", "WebhookSecret=$($cfg['WEBHOOK_SECRET'])", "ModelId=$($cfg['MODEL_ID'])")
# Parameters are NoEcho in CloudFormation; do not run with debug or transcript logging.
sam deploy --stack-name $stack --region $region --resolve-s3 --capabilities CAPABILITY_IAM --no-confirm-changeset --no-fail-on-empty-changeset --parameter-overrides $params; Check 'SAM deployment'
$out = aws cloudformation describe-stacks --stack-name $stack --region $region --query 'Stacks[0].Outputs' --output json --no-cli-pager | ConvertFrom-Json; Check 'Stack outputs'
$values = @{}; $out | ForEach-Object { $values[$_.OutputKey] = $_.OutputValue }
$env:VITE_API_URL = $values['ApiUrl']
Push-Location frontend
try { npm install --no-audit --no-fund; Check 'Frontend dependency install'; npm run build; Check 'Frontend build' } finally { Pop-Location; Remove-Item Env:VITE_API_URL -ErrorAction SilentlyContinue }
$bucket = $values['FrontendBucketName']; $dist = $values['DistributionId']
aws s3 sync frontend/dist "s3://$bucket" --delete --region $region --no-cli-pager; Check 'Frontend upload'
aws cloudfront create-invalidation --distribution-id $dist --paths '/*' --no-cli-pager; Check 'CloudFront invalidation'
Write-Host "`nWebsite: $($values['WebsiteUrl'])"
Write-Host "API: $($values['ApiUrl'])"
Write-Host "Webhook: $($values['WebhookUrl']) (configured automatically for new bots)"
Write-Host 'CloudFront invalidation may need to finish before the new frontend appears.'
