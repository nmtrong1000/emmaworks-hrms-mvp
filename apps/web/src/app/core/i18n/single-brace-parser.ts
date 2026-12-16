import { Injectable } from '@angular/core';
import { TranslateDefaultParser } from '@ngx-translate/core';

/** Values use single braces, `"Còn {days} ngày phép"`; ngx-translate's default is `{{days}}`. */
@Injectable()
export class SingleBraceParser extends TranslateDefaultParser {
  override templateMatcher = /{\s?([^{}\s]*)\s?}/g;
}
