import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { TranslateLoader, TranslationObject } from '@ngx-translate/core';
import { Observable, forkJoin, map } from 'rxjs';

export const LANGUAGES = ['vi', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = 'vi';

/** One translation file per language per module: assets/i18n/<language>/<module>.json. */
export const TRANSLATION_MODULES = [
  'common',
  'shell',
  'login',
  'dashboard',
  'employees',
  'attendance',
  'leave',
  'administration',
] as const;

@Injectable()
export class ModuleTranslationLoader implements TranslateLoader {
  private readonly http = inject(HttpClient);

  getTranslation(language: string): Observable<TranslationObject> {
    return forkJoin(
      TRANSLATION_MODULES.map((module) =>
        this.http.get<TranslationObject>(`/assets/i18n/${language}/${module}.json`),
      ),
    ).pipe(
      map((files) => files.reduce<TranslationObject>((all, file) => ({ ...all, ...file }), {})),
    );
  }
}
