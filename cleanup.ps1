$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$cfg=@{}; Get-Content .env | ForEach-Object { if ($_ -match '^\s*([^#=]+?)\s*=(.*)$') { $cfg[$Matches[1].Trim()]=$Matches[2].Trim() } }
$stack=$cfg['STACK_NAME']; $region=$cfg['AWS_REGION']
if ((Read-Host "Type DELETE to permanently delete $stack and its meeting data") -ne 'DELETE') { return }
$bucket=aws cloudformation describe-stacks --stack-name $stack --region $region --query 'Stacks[0].Outputs[?OutputKey==`FrontendBucketName`].OutputValue | [0]' --output text --no-cli-pager
if ($LASTEXITCODE -ne 0 -or !$bucket -or $bucket -eq 'None') { throw 'Could not find frontend bucket. Inspect the stack manually.' }
aws s3 rm "s3://$bucket" --recursive --region $region --no-cli-pager
if ($LASTEXITCODE -ne 0) { throw 'Bucket cleanup failed' }
sam delete --stack-name $stack --region $region --no-prompts
if ($LASTEXITCODE -ne 0) { throw 'Stack deletion failed; check CloudFormation.' }
Write-Host 'Stack deletion requested/completed. Check CloudFormation. Stop any running Attendee bots and delete retained recordings/transcripts separately. SAM-managed shared artifact bucket may remain.'
