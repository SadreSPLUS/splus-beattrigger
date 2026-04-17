using System;
using System.Runtime.InteropServices;
using System.Threading;

class Program {
    [DllImport("user32.dll", SetLastError = true)]
    public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
    
    // Virtual-Key codes
    // https://docs.microsoft.com/en-us/windows/win32/inputdev/virtual-key-codes
    
    static void Main(string[] args) {
        Console.WriteLine("READY");
        while(true) {
            string input = Console.ReadLine();
            if(input == null || input == "exit") break;
            
            byte vk;
            if (byte.TryParse(input, out vk)) {
                // Key down
                keybd_event(vk, 0, 0, UIntPtr.Zero);
                Thread.Sleep(30);
                // Key up (KEYEVENTF_KEYUP = 0x0002)
                keybd_event(vk, 0, 2, UIntPtr.Zero);
            }
        }
    }
}
