import { Duration, RemovalPolicy } from 'aws-cdk-lib';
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
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { Construct } from 'constructs';

export interface ApiGatewayProps {
  readonly handler: IFunction;
  readonly domainName: string;
  readonly webOrigin: string;
  readonly userPool: IUserPool;
  readonly userPoolClient: IUserPoolClient;
  readonly logRemovalPolicy: RemovalPolicy;
}

export const API_THROTTLE = { rateLimit: 50, burstLimit: 100 } as const;

// Text, not JSON.stringify, so that the status and the latency are numbers. `requestId` is the id
// the API answers with; `lambdaRequestId` is the one in the lines Lambda writes.
const ACCESS_LOG_FORMAT = `{${[
  '"requestId":"$context.requestId"',
  '"lambdaRequestId":"$context.awsEndpointRequestId"',
  '"method":"$context.httpMethod"',
  '"path":"$context.path"',
  '"status":$context.status',
  '"latencyMs":$context.responseLatency',
  '"authorizerError":"$context.authorizer.error"',
].join(',')}}`;

export class ApiGateway extends Construct {
  readonly httpApi: HttpApi;
  readonly domainName: DomainName;

  constructor(scope: Construct, id: string, props: ApiGatewayProps) {
    super(scope, id);

    // API Gateway is regional, so its certificate is in the stack's region.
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
    const accessLogs = new LogGroup(this, 'AccessLogs', {
      retention: RetentionDays.ONE_MONTH,
      removalPolicy: props.logRemovalPolicy,
    });
    stage.accessLogSettings = {
      destinationArn: accessLogs.logGroupArn,
      format: ACCESS_LOG_FORMAT,
    };

    const integration = new HttpLambdaIntegration('ApiFunction', props.handler);
    this.httpApi.addRoutes({
      path: '/health',
      methods: [HttpMethod.GET],
      integration,
    });
    // Methods listed, not ANY: ANY matches the OPTIONS preflight, which carries no token and
    // would get 401; API Gateway answers the preflight from corsPreflight.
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
