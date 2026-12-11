import { describe, expect, it } from 'vitest';

import { stewardModel } from '../../client/lib/itam/ai-chat.js';

const flash = { modelService: 'ollama', model: 'deepseek-v4.1-flash' };
const pro = { modelService: 'ollama', model: 'deepseek-v4.1-pro' };
const other = { modelService: 'openai', model: 'gpt-x' };

describe('the model a new ITAM conversation starts on', () => {
  it("keeps the reader's own choice while Asset Steward may answer with it", () => {
    expect(
      stewardModel(
        ['ollama/deepseek-v4.1-flash', 'ollama/deepseek-v4.1-pro'],
        [pro, flash],
      ),
    ).toEqual(pro);
  });

  it("starts on Asset Steward's default when the choice is not among its models", () => {
    expect(
      stewardModel(
        ['ollama/deepseek-v4.1-flash', 'ollama/deepseek-v4.1-pro'],
        [other, undefined, null],
      ),
    ).toEqual(flash);
  });

  it('keeps a slash inside the model name', () => {
    expect(stewardModel(['openrouter/anthropic/claude'], [])).toEqual({
      modelService: 'openrouter',
      model: 'anthropic/claude',
    });
  });

  it('leaves the model to the caller when Asset Steward has none', () => {
    expect(stewardModel([], [flash])).toBeUndefined();
  });
});
