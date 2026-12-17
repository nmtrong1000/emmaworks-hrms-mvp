import { Duration } from 'aws-cdk-lib';
import { HttpApi } from 'aws-cdk-lib/aws-apigatewayv2';
import { Alarm, MathExpression, Metric, TreatMissingData } from 'aws-cdk-lib/aws-cloudwatch';
import { SnsAction } from 'aws-cdk-lib/aws-cloudwatch-actions';
import { FilterPattern, IFilterPattern, ILogGroup, MetricFilter } from 'aws-cdk-lib/aws-logs';
import { Subscription, SubscriptionProtocol, Topic } from 'aws-cdk-lib/aws-sns';
import { StringParameter } from 'aws-cdk-lib/aws-ssm';
import { Construct } from 'constructs';
import { ApiFunction } from './api-function';
import { EnvironmentSettings, getParameterName } from './config';
import { ScheduledJobs } from './scheduled-jobs';

export interface AlarmsProps {
  readonly settings: EnvironmentSettings;
  readonly httpApi: HttpApi;
  readonly apiFunction: ApiFunction;
  readonly scheduledJobs: ScheduledJobs;
}

const PERIOD = Duration.minutes(5);

export class Alarms extends Construct {
  constructor(scope: Construct, id: string, props: AlarmsProps) {
    super(scope, id);

    const { settings, httpApi, apiFunction, scheduledJobs } = props;
    const topic = new Topic(this, 'Topic');
    new Subscription(this, 'Email', {
      topic,
      protocol: SubscriptionProtocol.EMAIL,
      // Created by hand before the deploy, so no personal address is in the repository.
      endpoint: StringParameter.valueForStringParameter(
        this,
        getParameterName(settings.name, 'alarm-email'),
      ),
    });

    const apiErrors = new Alarm(this, 'ApiErrors', {
      alarmDescription: 'The API answered at least 3 requests with a server error in 5 minutes',
      metric: httpApi.metricServerError({ period: PERIOD, statistic: 'Sum' }),
      threshold: 3,
      evaluationPeriods: 1,
      treatMissingData: TreatMissingData.NOT_BREACHING,
    });

    const loggedFailures = new Metric({
      namespace: `Emmaworks/${settings.name}`,
      metricName: 'LoggedFailures',
      period: PERIOD,
      statistic: 'Sum',
    });
    const countFailures = (name: string, logGroup: ILogGroup, filterPattern: IFilterPattern) =>
      new MetricFilter(this, name, {
        logGroup,
        filterPattern,
        metricNamespace: loggedFailures.namespace,
        metricName: loggedFailures.metricName,
        defaultValue: 0,
      });
    const isError = FilterPattern.stringValue('$.level', '=', 'error');
    // Failed requests have their own alarm, with a higher threshold.
    countFailures(
      'ApiFailures',
      apiFunction.logGroup,
      FilterPattern.all(isError, FilterPattern.stringValue('$.event', '!=', 'request.failed')),
    );
    countFailures('JobFailures', scheduledJobs.logGroup, isError);

    const silentFailures = new Alarm(this, 'SilentFailures', {
      alarmDescription: 'A scheduled job crashed, or an email or a job step failed and was logged',
      metric: new MathExpression({
        expression: 'FILL(jobErrors, 0) + FILL(loggedFailures, 0)',
        usingMetrics: {
          jobErrors: scheduledJobs.function.metricErrors({ period: PERIOD, statistic: 'Sum' }),
          loggedFailures,
        },
        period: PERIOD,
      }),
      threshold: 1,
      // FILL puts 0 where a count is still on its way; looking back 3 periods catches it later.
      evaluationPeriods: 3,
      datapointsToAlarm: 1,
      treatMissingData: TreatMissingData.NOT_BREACHING,
    });

    for (const alarm of [apiErrors, silentFailures]) {
      alarm.addAlarmAction(new SnsAction(topic));
    }
  }
}
