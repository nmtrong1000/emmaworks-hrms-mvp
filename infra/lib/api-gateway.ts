import { Certificate, CertificateValidation } from 'aws-cdk-lib/aws-certificatemanager';
import {
  CfnStage,
  CorsHttpMethod,
  DomainName,
  HttpApi,
  HttpMethod,
} from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { IFunction } from 'aws-cdk-lib/aws-lambda';
import { Construct } from 'constructs';

export interface ApiGatewayProps {
  readonly handler: IFunction;
  /** Host name of the API. */
  readonly domainName: string;
  /** Origin of the web app, allowed by CORS: https://<web domain>. */
  readonly webOrigin: string;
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
          CorsHttpMethod.PATCH,
          CorsHttpMethod.DELETE,
        ],
        allowHeaders: ['Authorization', 'Content-Type'],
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

    // Phase 1: the health route is the only route, and the only one without a token (NFR-08).
    // Routes added with login (phase 2) use the Cognito JWT authorizer.
    this.httpApi.addRoutes({
      path: '/health',
      methods: [HttpMethod.GET],
      integration: new HttpLambdaIntegration('ApiFunction', props.handler),
    });
  }
}
