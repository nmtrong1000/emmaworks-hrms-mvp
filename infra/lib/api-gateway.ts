import { Duration } from 'aws-cdk-lib';
import { Certificate, CertificateValidation } from 'aws-cdk-lib/aws-certificatemanager';
import {
  CfnStage,
  CorsHttpMethod,
  DomainName,
  HttpApi,
  HttpMethod,
} from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpUserPoolAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { IUserPool, IUserPoolClient } from 'aws-cdk-lib/aws-cognito';
import { IFunction } from 'aws-cdk-lib/aws-lambda';
import { Construct } from 'constructs';

export interface ApiGatewayProps {
  readonly handler: IFunction;
  /** Host name of the API. */
  readonly domainName: string;
  /** Origin of the web app, allowed by CORS: https://<web domain>. */
  readonly webOrigin: string;
  /** User pool and web app client whose access tokens the API accepts. */
  readonly userPool: IUserPool;
  readonly userPoolClient: IUserPoolClient;
}

/** NFR-17: 50 requests / s steady, 100 burst. */
export const API_THROTTLE = { rateLimit: 50, burstLimit: 100 } as const;

/** HLD C2 "API Gateway": the HTTP API in front of the API Function. */
export class ApiGateway extends Construct {
  readonly httpApi: HttpApi;
  readonly domainName: DomainName;

  constructor(scope: Construct, id: string, props: ApiGatewayProps) {
    super(scope, id);

    // API Gateway is regional, so its certificate is in the stack's region. The DNS validation
    // record is added by hand in GoDaddy (docs/DEPLOY_RUNBOOK.md).
    const certificate = new Certificate(this, 'Certificate', {
      domainName: props.domainName,
      validation: CertificateValidation.fromDns(),
    });
    this.domainName = new DomainName(this, 'DomainName', {
      domainName: props.domainName,
      certificate,
    });

    this.httpApi = new HttpApi(this, 'HttpApi', {
      defaultDomainMapping: { domainName: this.domainName },
      corsPreflight: {
        allowOrigins: [props.webOrigin],
        allowMethods: [
          CorsHttpMethod.GET,
          CorsHttpMethod.POST,
          CorsHttpMethod.PUT,
          CorsHttpMethod.PATCH,
          CorsHttpMethod.DELETE,
        ],
        allowHeaders: ['Authorization', 'Content-Type'],
        // Browsers reuse a preflight answer for 15 minutes instead of asking before every call.
        maxAge: Duration.minutes(15),
      },
    });

    const stage = this.httpApi.defaultStage?.node.defaultChild;
    if (!(stage instanceof CfnStage)) {
      throw new Error('The HTTP API has no default stage');
    }
    stage.defaultRouteSettings = {
      throttlingRateLimit: API_THROTTLE.rateLimit,
      throttlingBurstLimit: API_THROTTLE.burstLimit,
    };

    const integration = new HttpLambdaIntegration('ApiFunction', props.handler);
    // The health route is the only one without a token (NFR-08).
    this.httpApi.addRoutes({
      path: '/health',
      methods: [HttpMethod.GET],
      integration,
    });
    // Every other route needs a valid access token of the web app client (ADR 0006); the API
    // routes them itself, so a new route needs no change here. Not ANY: ANY matches the browser's
    // OPTIONS preflight, which carries no token and would get 401. With no OPTIONS route,
    // API Gateway answers the preflight from corsPreflight.
    this.httpApi.addRoutes({
      path: '/{proxy+}',
      methods: [
        HttpMethod.GET,
        HttpMethod.POST,
        HttpMethod.PUT,
        HttpMethod.PATCH,
        HttpMethod.DELETE,
      ],
      integration,
      authorizer: new HttpUserPoolAuthorizer('Cognito', props.userPool, {
        userPoolClients: [props.userPoolClient],
      }),
    });
  }
}
