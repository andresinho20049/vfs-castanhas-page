import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { LambdaClient } from "@aws-sdk/client-lambda";
import { S3Client } from "@aws-sdk/client-s3";
import { BedrockRuntimeClient } from "@aws-sdk/client-bedrock-runtime";
import { VFS_ENV } from "@/lib/services/env";

const globalForAws = globalThis as unknown as {
  __vfsDynamoDocClient?: DynamoDBDocumentClient;
  __vfsLambdaClient?: LambdaClient;
  __vfsS3Client?: S3Client;
  __vfsBedrockClient?: BedrockRuntimeClient;
};

export function getDynamoDocClient(): DynamoDBDocumentClient {
  if (!globalForAws.__vfsDynamoDocClient) {
    const baseClient = new DynamoDBClient({
      region: VFS_ENV.awsRegion,
      ...(VFS_ENV.dynamoEndpoint
        ? { endpoint: VFS_ENV.dynamoEndpoint }
        : {}),
    });

    globalForAws.__vfsDynamoDocClient = DynamoDBDocumentClient.from(
      baseClient,
      {
        marshallOptions: {
          removeUndefinedValues: true,
          convertEmptyValues: false,
        },
      }
    );
  }

  return globalForAws.__vfsDynamoDocClient;
}

export function getLambdaClient(): LambdaClient {
  if (!globalForAws.__vfsLambdaClient) {
    globalForAws.__vfsLambdaClient = new LambdaClient({
      region: VFS_ENV.awsRegion,
    });
  }
  return globalForAws.__vfsLambdaClient;
}

export function getS3Client(): S3Client {
  if (!globalForAws.__vfsS3Client) {
    globalForAws.__vfsS3Client = new S3Client({
      region: VFS_ENV.awsRegion,
      ...(VFS_ENV.s3.endpoint
        ? { endpoint: VFS_ENV.s3.endpoint, forcePathStyle: true }
        : {}),
    });
  }
  return globalForAws.__vfsS3Client;
}

export function getBedrockRuntimeClient(): BedrockRuntimeClient {
  if (!globalForAws.__vfsBedrockClient) {
    globalForAws.__vfsBedrockClient = new BedrockRuntimeClient({
      region: VFS_ENV.bedrock.region,
      ...(VFS_ENV.bedrock.endpointUrl
        ? { endpoint: VFS_ENV.bedrock.endpointUrl }
        : {}),
    });
  }
  return globalForAws.__vfsBedrockClient;
}
