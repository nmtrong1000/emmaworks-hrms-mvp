import { Inject, Injectable } from '@nestjs/common';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
import { APP_CONFIG, type AppConfig } from '@api/common/config/app-config';

/** The parts of a verified access token the API uses. */
export interface VerifiedToken {
  readonly sub: string;
  readonly groups: readonly string[];
}

function createJwtVerifier(config: AppConfig) {
  return CognitoJwtVerifier.create({
    userPoolId: config.cognitoUserPoolId,
    clientId: config.cognitoClientId,
    tokenUse: 'access',
  });
}

/** Verifies Cognito access tokens of the web app client (ADR 0012). */
@Injectable()
export class TokenVerifier {
  /** Exposed so tests can give it their own key set instead of the user pool's. */
  readonly jwtVerifier: ReturnType<typeof createJwtVerifier>;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    // The key set is fetched on the first verify and cached for the life of the instance.
    this.jwtVerifier = createJwtVerifier(config);
  }

  /** Throws when the token is not a valid, unexpired access token of the user pool. */
  async verify(token: string): Promise<VerifiedToken> {
    const payload = await this.jwtVerifier.verify(token);
    return { sub: payload.sub, groups: payload['cognito:groups'] ?? [] };
  }
}
