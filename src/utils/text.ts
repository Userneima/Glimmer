import { getDiaryBodyText } from './diaryPreview.ts';

// 字数只数正文：跳过小标题，和列表摘要用同一套正文提取，免得两处口径不一样。
export const getDiaryWordCount = (htmlContent: string): number => {
  if (!htmlContent) {
    return 0;
  }

  const text = getDiaryBodyText(htmlContent);
  if (!text) {
    return 0;
  }

  const cjkMatches = text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu) ?? [];
  const cjkCount = cjkMatches.length;

  const nonCjkText = text.replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu, ' ');
  const wordMatches = nonCjkText.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? [];

  return cjkCount + wordMatches.length;
};
