using System;
using System.Windows.Forms;

// A one-off, masked Windows dialog. The only output is a private pipe to Electron main.
internal static class Secret
{
    public static void Prompt() {
        using (var form = new Form { Text = "ORBIT · OpenAI API key", Width = 460, Height = 170,
            StartPosition = FormStartPosition.CenterScreen, FormBorderStyle = FormBorderStyle.FixedDialog,
            MaximizeBox = false, MinimizeBox = false, TopMost = true }) {
            var field = new TextBox { Left = 15, Top = 43, Width = 410, MaxLength = 410, UseSystemPasswordChar = true };
            var cancel = new Button { Text = "Cancel", Left = 245, Top = 84, DialogResult = DialogResult.Cancel };
            var save = new Button { Text = "Save", Left = 335, Top = 84, DialogResult = DialogResult.OK };
            form.Controls.Add(new Label { Text = "Stored encrypted for this Windows account. API charges may apply.", Left = 15, Top = 15, Width = 415 });
            form.Controls.AddRange(new Control[] { field, cancel, save });
            form.CancelButton = cancel;
            form.AcceptButton = save;
            if (form.ShowDialog() == DialogResult.OK) Console.Write(field.Text.Trim());
            field.Clear();
        }
    }
}
