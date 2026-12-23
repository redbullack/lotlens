#!/usr/bin/env bash
# AWS CloudShell에서 실행한다. 배치 이미지를 만들어 ECR에 올리고, 원본 파일을 S3에 올린다.
set -euo pipefail
cd "$(dirname "$0")/../.."

region=${AWS_REGION:?AWS_REGION이 없습니다}
account=$(aws sts get-caller-identity --query Account --output text)
registry="$account.dkr.ecr.$region.amazonaws.com"
bucket="lotlens-$account-$region"

aws ecr get-login-password | docker login --username AWS --password-stdin "$registry"
docker build --platform linux/amd64 -t "$registry/lotlens-batch:latest" batch
docker push "$registry/lotlens-batch:latest"

aws s3 cp infra/aws/templates "s3://$bucket/templates/" --recursive
echo "완료: 이미지와 원본 파일을 올렸습니다."
