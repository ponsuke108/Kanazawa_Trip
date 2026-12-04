// ErrorCode ごとに 6.5 の文言を返す（要件定義書 10.2）
import { isApiError } from '@/api/errors';
import { AuthMessages, Messages, ShopMessages } from '@/constants/messages';

export function errorMessage(e: unknown): string {
  if (!isApiError(e)) return Messages.unknown;
  switch (e.code) {
    case 'NETWORK':
      return Messages.network;
    case 'UNAUTHORIZED':
      return Messages.sessionExpired;
    case 'FORBIDDEN':
      return Messages.forbidden;
    case 'AUTH_INVALID_CREDENTIALS':
      return AuthMessages.invalidCredentials;
    case 'AUTH_EMAIL_TAKEN':
      return AuthMessages.emailTaken;
    case 'OUT_OF_AREA':
      return Messages.outOfArea;
    case 'PLACE_SEARCH_DISABLED':
      return Messages.placeSearchDisabled;
    case 'PLACE_SEARCH_FAILED':
      return Messages.placeSearchFailed;
    // （v28、K78）6.6 S-19
    case 'INVITE_INVALID':
      return ShopMessages.inviteInvalid;
    case 'TOO_MANY_ATTEMPTS':
      return ShopMessages.tooManyAttempts;
    case 'VALIDATION':
      return e.issues[0]?.message ?? Messages.unknown;
    default:
      return Messages.unknown;
  }
}
