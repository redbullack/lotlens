#!/usr/bin/env bash
# AWS CloudShell에서 배치를 한 번 실행하고, 끝날 때까지 기다려 로그를 보여준다.
#   infra/aws/run.sh        오늘 파일만 처리
#   infra/aws/run.sh 30     오늘까지 30일치 처리 (처음 한 번)
set -euo pipefail

days=${1:-1}
output() {
  aws cloudformation describe-stacks --stack-name lotlens \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text
}

result=$(aws ecs run-task --cluster lotlens --task-definition lotlens-batch --launch-type FARGATE \
  --network-configuration "awsvpcConfiguration={subnets=[$(output SubnetId)],securityGroups=[$(output SecurityGroupId)],assignPublicIp=ENABLED}" \
  --overrides "{\"containerOverrides\":[{\"name\":\"batch\",\"command\":[\"scheduled\",\"$days\"]}]}" \
  --query '[tasks[0].taskArn, failures[0].reason]' --output text)
read -r task failure <<< "$result"
if [ "$task" = None ]; then
  echo "시작하지 못했습니다: $failure" >&2
  exit 1
fi

echo "시작했습니다. 끝날 때까지 기다립니다..."
aws ecs wait tasks-stopped --cluster lotlens --tasks "$task"
aws ecs describe-tasks --cluster lotlens --tasks "$task" \
  --query 'tasks[0].{"종료 코드":containers[0].exitCode,"사유":stoppedReason}' --output table
aws logs get-log-events --log-group-name /ecs/lotlens-batch --log-stream-name "run/batch/${task##*/}" \
  --query 'events[].message' --output text | tr '\t' '\n' |
  grep -vE '^ +at |^--- End of' | tail -n 20 # 호출 경로는 빼고 오류 내용만 보여준다. 전체는 CloudWatch Logs에 있다.
