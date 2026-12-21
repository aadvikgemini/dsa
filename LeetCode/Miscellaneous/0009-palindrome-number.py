# Problem: Palindrome Number
# Problem ID: 9
# Platform: LeetCode
# Difficulty: Easy
# Topic: Math
# Language: Python3
# Link: https://leetcode.com/problems/palindrome-number/
# Submission ID: 2221907362

class Solution:
    def isPalindrome(self, x: int) -> bool:
        n=x
        ans=0
        while n>0:
            ld=n%10
            ans=ans*10+ld
            n=n//10
        if(x==ans):
            return True
        else:
            return False
