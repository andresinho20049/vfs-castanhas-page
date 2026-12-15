import {
  PutCommand,
  QueryCommand,
  ScanCommand,
} from "@aws-sdk/lib-dynamodb";
import type { CommunityPostRecord } from "@/lib/types";
import { getDynamoDocClient } from "@/lib/aws/clients";
import { withDynamoFallback } from "@/lib/aws/persistence";
import { VFS_ENV } from "@/lib/services/env";
import { getMemoryStore } from "@/lib/services/store";

type DynamoCommunityItem = CommunityPostRecord & {
  postId: string;
  itemType: "META";
  publishStatus: "PUBLISHED" | "DRAFT";
  createdAt: string;
};

function toDomain(item: DynamoCommunityItem): CommunityPostRecord {
  const { postId, itemType, publishStatus, createdAt, ...rest } = item;
  void itemType;
  void publishStatus;
  void createdAt;
  return { ...rest, id: rest.id ?? postId };
}

export const communityRepository = {
  async list(includeUnpublished = false): Promise<CommunityPostRecord[]> {
    return withDynamoFallback(
      "community.list",
      async () => {
        const client = getDynamoDocClient();
        if (!includeUnpublished) {
          const res = await client.send(
            new QueryCommand({
              TableName: VFS_ENV.tables.community,
              IndexName: "GSI_PublishedFeed",
              KeyConditionExpression: "publishStatus = :pub",
              ExpressionAttributeValues: { ":pub": "PUBLISHED" },
              ScanIndexForward: false,
            })
          );
          return ((res.Items ?? []) as DynamoCommunityItem[]).map(toDomain);
        }

        const res = await client.send(
          new ScanCommand({
            TableName: VFS_ENV.tables.community,
            FilterExpression: "itemType = :meta",
            ExpressionAttributeValues: { ":meta": "META" },
          })
        );
        return ((res.Items ?? []) as DynamoCommunityItem[]).map(toDomain);
      },
      () => {
        const posts = getMemoryStore().communityPosts;
        return includeUnpublished
          ? [...posts]
          : posts.filter((p) => p.published);
      }
    );
  },

  async create(post: CommunityPostRecord): Promise<CommunityPostRecord> {
    return withDynamoFallback(
      "community.create",
      async () => {
        const client = getDynamoDocClient();
        const item: DynamoCommunityItem = {
          ...post,
          postId: post.id,
          itemType: "META",
          publishStatus: post.published ? "PUBLISHED" : "DRAFT",
          createdAt: new Date().toISOString(),
        };
        await client.send(
          new PutCommand({
            TableName: VFS_ENV.tables.community,
            Item: item,
          })
        );
        return post;
      },
      () => {
        getMemoryStore().communityPosts.unshift(post);
        return post;
      }
    );
  },
};
