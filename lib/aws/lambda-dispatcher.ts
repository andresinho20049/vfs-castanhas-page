import { InvokeCommand } from "@aws-sdk/client-lambda";
import { getLambdaClient } from "@/lib/aws/clients";
import { isLambdaInvokeEnabled, VFS_ENV } from "@/lib/services/env";
import {
  handler as localNotificationsHandler,
  type NotificationsWorkerEvent,
  type NotificationsWorkerResult,
} from "@/lambdas/notifications-worker/handler";
import {
  handler as localOrderLifecycleHandler,
  type OrderLifecycleEvent,
  type OrderLifecycleResult,
} from "@/lambdas/order-lifecycle/handler";

async function invokeRemoteLambda<TEvent, TResult>(
  functionName: string,
  payload: TEvent
): Promise<TResult> {
  const client = getLambdaClient();
  const res = await client.send(
    new InvokeCommand({
      FunctionName: functionName,
      InvocationType: "RequestResponse",
      Payload: Buffer.from(JSON.stringify(payload), "utf-8"),
    })
  );

  if (res.FunctionError) {
    throw new Error(
      `Erro retornado pela AWS Lambda "${functionName}": ${res.FunctionError}`
    );
  }

  const decoded = res.Payload
    ? Buffer.from(res.Payload).toString("utf-8")
    : "{}";
  return JSON.parse(decoded) as TResult;
}

export async function dispatchNotificationsLambda(
  event: NotificationsWorkerEvent
): Promise<NotificationsWorkerResult> {
  if (isLambdaInvokeEnabled()) {
    return invokeRemoteLambda<
      NotificationsWorkerEvent,
      NotificationsWorkerResult
    >(VFS_ENV.lambda.notificationsFunctionName, event);
  }
  return localNotificationsHandler(event);
}

export async function dispatchOrderLifecycleLambda(
  event: OrderLifecycleEvent
): Promise<OrderLifecycleResult> {
  if (isLambdaInvokeEnabled()) {
    return invokeRemoteLambda<OrderLifecycleEvent, OrderLifecycleResult>(
      VFS_ENV.lambda.orderLifecycleFunctionName,
      event
    );
  }
  return localOrderLifecycleHandler(event);
}
