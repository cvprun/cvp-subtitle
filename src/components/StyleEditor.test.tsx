import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import {parseAssColor} from '@/lib/color';
import {parseAssDocument} from '@/lib/document';
import type {AssStyle} from '@/lib/document';

import StyleEditor from '@/components/StyleEditor';

const DOC = parseAssDocument(`[Script Info]
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,48,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,2,1,2,20,20,40,1
Style: Title,Arial,72,&H00FFFF00,&H000000FF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,3,2,8,20,20,40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`);

/** tsconfig 의 lib 이 Array#at 를 포함하지 않아 인덱스로 마지막 호출을 읽는다. */
function lastCall(mock: ReturnType<typeof vi.fn>): [AssStyle, string | undefined] {
  return mock.mock.calls[mock.mock.calls.length - 1] as [AssStyle, string | undefined];
}

describe('StyleEditor', () => {
  it('lists every style and opens the first one', () => {
    render(<StyleEditor styles={DOC.styles} />);
    expect(screen.getAllByTestId('style-item')).toHaveLength(2);
    expect(screen.getByTestId('style-name')).toHaveValue('Default');
  });

  it('switches the form to another style', async () => {
    render(<StyleEditor styles={DOC.styles} />);
    await userEvent.click(screen.getAllByTestId('style-item')[1]);
    expect(screen.getByTestId('style-name')).toHaveValue('Title');
    expect(screen.getByTestId('style-size')).toHaveValue(72);
  });

  it('renames a style and reports the previous name so cues can follow', async () => {
    const onChange = vi.fn();
    render(<StyleEditor styles={DOC.styles} onChange={onChange} />);

    await userEvent.type(screen.getByTestId('style-name'), 'X');
    const [style, previousName] = lastCall(onChange);
    expect(style.Name).toBe('DefaultX');
    expect(previousName).toBe('Default');
  });

  it('shows an ASS colour in the picker in RGB order', () => {
    render(<StyleEditor styles={DOC.styles} />);
    // &H00FFFFFF is opaque white.
    expect(screen.getByTestId('style-color-PrimaryColour')).toHaveValue('#ffffff');
  });

  it('writes a picked colour back in the ASS byte order', () => {
    const onChange = vi.fn();
    render(<StyleEditor styles={DOC.styles} onChange={onChange} />);

    fireEvent.change(screen.getByTestId('style-color-PrimaryColour'), {
      target: {value: '#ff8800'},
    });
    const [style] = lastCall(onChange);
    // Stored as AABBGGRR: opaque, blue 00, green 88, red FF.
    expect(style.PrimaryColour).toBe('&H000088FF');
    expect(parseAssColor(style.PrimaryColour)).toEqual({hex: '#ff8800', opacity: 1});
  });

  it('keeps the hue when only the opacity changes', () => {
    const onChange = vi.fn();
    render(<StyleEditor styles={DOC.styles} onChange={onChange} />);

    fireEvent.change(screen.getByTestId('style-opacity-PrimaryColour'), {
      target: {value: '0.5'},
    });
    const [style] = lastCall(onChange);
    const parsed = parseAssColor(style.PrimaryColour);
    expect(parsed.hex).toBe('#ffffff');
    expect(parsed.opacity).toBeCloseTo(0.5, 1);
  });

  it('renders ASS boolean fields, which use -1 for true', async () => {
    const onChange = vi.fn();
    render(<StyleEditor styles={DOC.styles} onChange={onChange} />);
    expect(screen.getByTestId('style-Bold')).not.toBeChecked();

    await userEvent.click(screen.getByTestId('style-Bold'));
    expect(lastCall(onChange)[0].Bold).toBe('-1');
  });

  it('maps the alignment grid to numpad values', async () => {
    const onChange = vi.fn();
    render(<StyleEditor styles={DOC.styles} onChange={onChange} />);
    expect(screen.getByTestId('style-align-2')).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(screen.getByTestId('style-align-8'));
    expect(lastCall(onChange)[0].Alignment).toBe('8');
  });

  it('toggles BorderStyle between outline and opaque box', async () => {
    const onChange = vi.fn();
    render(<StyleEditor styles={DOC.styles} onChange={onChange} />);
    await userEvent.click(screen.getByTestId('style-BorderStyle'));
    expect(lastCall(onChange)[0].BorderStyle).toBe('3');
  });

  it('adds a style under a name that is not taken', async () => {
    const onChange = vi.fn();
    render(<StyleEditor styles={DOC.styles} onChange={onChange} />);

    await userEvent.click(screen.getByTestId('style-add'));
    const [style, previousName] = lastCall(onChange);
    expect(style.Name).toBe('Default copy');
    // No previous name means "add", not "rename".
    expect(previousName).toBeUndefined();
  });

  it('warns how many cues use the style before deleting', () => {
    render(<StyleEditor styles={DOC.styles} usage={{Default: 3}} />);
    expect(screen.getByTestId('style-usage')).toHaveTextContent('3');
  });

  it('will not delete the only remaining style', () => {
    render(<StyleEditor styles={[DOC.styles[0]]} />);
    expect(screen.getByTestId('style-delete')).toBeDisabled();
  });

  it('follows a style chosen from outside', () => {
    const onSelect = vi.fn();
    const {rerender} = render(
      <StyleEditor styles={DOC.styles} selectedName="Title" onSelect={onSelect} />
    );
    expect(screen.getByTestId('style-name')).toHaveValue('Title');

    rerender(
      <StyleEditor styles={DOC.styles} selectedName="Default" onSelect={onSelect} />
    );
    expect(screen.getByTestId('style-name')).toHaveValue('Default');
  });

  it('draws a sample of each style on its card', () => {
    render(<StyleEditor styles={DOC.styles} />);
    const [, title] = screen.getAllByTestId('style-item');
    const sample = title.querySelector('[aria-hidden="true"]') as HTMLElement;
    // Title 은 굵다. 색은 그 스타일의 기본색이다.
    expect(sample.style.fontWeight).toBe('700');
    expect(sample.style.color).not.toBe('');
  });

  it('folds the rarer fields under advanced', () => {
    render(<StyleEditor styles={DOC.styles} />);
    const advanced = screen.getByTestId('style-advanced');
    expect(advanced).toContainElement(screen.getByTestId('style-MarginV'));
    expect(advanced).not.toContainElement(screen.getByTestId('style-size'));
  });

  it('disables the form in read-only mode', () => {
    render(<StyleEditor styles={DOC.styles} readOnly />);
    expect(screen.getByTestId('style-name')).toBeDisabled();
    expect(screen.getByTestId('style-add')).toBeDisabled();
    expect(screen.getByTestId('style-align-5')).toBeDisabled();
  });
});
