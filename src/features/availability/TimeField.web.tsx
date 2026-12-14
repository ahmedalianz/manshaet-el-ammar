import { useId } from 'react';
import { useAppTheme } from '../../theme/ThemeProvider';
import { fontFamily } from '../../theme/typography';

export function TimeField({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const { colors, resolved } = useAppTheme();
  return (
    <div
      style={{
        flexGrow: 1,
        flexBasis: 130,
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}
    >
      <label
        htmlFor={id}
        style={{ color: colors.textSecondary, fontFamily: fontFamily.regular }}
      >
        {label}
      </label>
      <input
        id={id}
        type="time"
        value={value}
        disabled={disabled}
        step={60}
        onChange={(event) => {
          if (/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(event.target.value))
            onChange(event.target.value);
        }}
        style={{
          boxSizing: 'border-box',
          width: '100%',
          minHeight: 54,
          borderRadius: 14,
          padding: 12,
          fontSize: 16,
          colorScheme: resolved,
          color: colors.textPrimary,
          background: colors.inputBackground,
          border: `1px solid ${colors.inputBorder}`,
        }}
      />
    </div>
  );
}
