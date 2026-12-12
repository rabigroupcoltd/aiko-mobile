export type CallStatus = 'RINGING' | 'ACTIVE' | 'ENDED';

export type CallEndReason = 'MISSED' | 'DECLINED' | 'CANCELLED' | 'COMPLETED' | 'REPLACED';

export type CallPartyRole = 'CUSTOMER' | 'RIDER';

export interface CallParty {
  id: string;
  name: string | null;
  photoUrl: string | null;
  role: CallPartyRole;
}

/** An in-app voice call between the customer and the rider on one order. */
export interface Call {
  id: string;
  orderId: string;
  orderCode: string | null;
  roomName: string;
  status: CallStatus;
  caller: CallParty;
  callee: CallParty;
  createdAt: string;
  answeredAt: string | null;
  endedAt: string | null;
  endReason: CallEndReason | null;
  endedBy: string | null;
}

/** What the phone needs to join the call's LiveKit room. */
export interface CallConnection {
  url: string;
  token: string;
}

export interface JoinedCall {
  call: Call;
  connection: CallConnection;
}

/** Shown on the call screen before the server has answered. */
export interface CallPeerHint {
  name?: string | null;
  photoUrl?: string | null;
  role: CallPartyRole;
}
