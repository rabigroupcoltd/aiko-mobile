import AxiosWithToken from '@/constants/api_management/MyHttpHelperWithToken';
import type { ApiResponse } from '@/modules/shared/apiTypes';
import type { Call, JoinedCall } from './callsTypes';

// Plain functions rather than react-query hooks: calls are driven from push
// handlers, notification buttons and socket events as much as from screens.

export async function startCall(orderId: string): Promise<JoinedCall> {
  const { data } = await AxiosWithToken.post<ApiResponse<JoinedCall>>(`/orders/${orderId}/calls`);
  return data.data;
}

export async function getCall(callId: string): Promise<Call> {
  const { data } = await AxiosWithToken.get<ApiResponse<Call>>(`/calls/${callId}`);
  return data.data;
}

export async function acceptCall(callId: string): Promise<JoinedCall> {
  const { data } = await AxiosWithToken.post<ApiResponse<JoinedCall>>(`/calls/${callId}/accept`);
  return data.data;
}

export async function declineCall(callId: string): Promise<Call> {
  const { data } = await AxiosWithToken.post<ApiResponse<Call>>(`/calls/${callId}/decline`);
  return data.data;
}

export async function endCall(callId: string): Promise<Call> {
  const { data } = await AxiosWithToken.post<ApiResponse<Call>>(`/calls/${callId}/end`);
  return data.data;
}
