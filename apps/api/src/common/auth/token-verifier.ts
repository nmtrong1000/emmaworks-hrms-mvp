import { Inject, Injectable } from '@nestjs/common';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
import { APP_CONFIG, type AppConfig } from '@api/common/config/app-config';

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

@Injectable()
export class TokenVerifier {
  /** Exposed so tests can give it their own key set instead of the user pool's. */
  readonly jwtVerifier: ReturnType<typeof createJwtVerifier>;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.jwtVerifier = createJwtVerifier(config);
  }

  async verify(token: string): Promise<VerifiedToken> {
    const payload = await this.jwtVerifier.verify(token);
    return { sub: payload.sub, groups: payload['cognito:groups'] ?? [] };
  }
}
